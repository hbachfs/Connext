using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;

namespace Connext.Api.Services;

public static class JwtBearerSetup
{
    public static void Configure(JwtBearerOptions options, IConfigurationSection jwtSettings)
    {
        var secretKey = jwtSettings["SecretKey"]
            ?? throw new InvalidOperationException("JWT SecretKey is not configured.");

        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var accessToken = context.Request.Query["access_token"];
                if (!string.IsNullOrEmpty(accessToken) &&
                    context.HttpContext.Request.Path.StartsWithSegments("/hubs/chat"))
                    context.Token = accessToken;

                return Task.CompletedTask;
            },
            OnTokenValidated = async context =>
            {
                var sid = context.Principal?.FindFirst(UserAccountService.SessionClaimType)?.Value;
                if (!Guid.TryParse(sid, out var sessionId))
                    return;
                var accounts = context.HttpContext.RequestServices.GetService<IUserAccountService>();
                if (accounts is not null && !await accounts.TouchSessionAsync(sessionId))
                    context.Fail("Phiên đăng nhập đã bị đăng xuất từ thiết bị khác.");
            }
        };

        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwtSettings["Issuer"],
            ValidAudience = jwtSettings["Audience"],
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secretKey)),
            ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
            ClockSkew = TimeSpan.Zero
        };
    }
}
