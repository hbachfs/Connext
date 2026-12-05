using System.Net;
using Connext.Api.Hubs;
using Connext.Api.Services;
using Connext.Data;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.RateLimiting;

var builder = WebApplication.CreateBuilder(args);
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
var knownProxies = builder.Configuration.GetSection("ForwardedHeaders:KnownProxies").Get<string[]>() ?? [];

// ===== Database Context =====
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlServer(
        builder.Configuration.GetConnectionString("DefaultConnection")));

// ===== JWT Authentication =====
var jwtSettings = builder.Configuration.GetSection("JwtSettings");

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options => JwtBearerSetup.Configure(options, jwtSettings));

builder.Services.AddAuthorization();
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    foreach (var address in knownProxies)
    {
        if (!IPAddress.TryParse(address, out var proxy))
            throw new InvalidOperationException($"Forwarded proxy address '{address}' is invalid.");
        options.KnownProxies.Add(proxy);
    }
});
builder.Services.AddExceptionHandler<SafeProductionExceptionHandler>();
builder.Services.AddSignalR();
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy(AuthRateLimitPolicy.Name, AuthRateLimitPolicy.GetPartition);
});
builder.Services.AddCors(options => options.AddPolicy("Frontend", policy =>
    policy.WithOrigins(allowedOrigins)
        .AllowAnyHeader()
        .AllowAnyMethod()
        .AllowCredentials()));

// ===== Dependency Injection =====
builder.Services.AddScoped<IJwtTokenService, JwtTokenService>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<IContactService, ContactService>();
builder.Services.AddScoped<IMessageExtrasService, MessageExtrasService>(); // bổ sung API còn thiếu cho FE
builder.Services.AddScoped<IUserAccountService, UserAccountService>(); // bổ sung API còn thiếu cho FE
builder.Services.AddScoped<IGroupAvatarService, GroupAvatarService>(); // bổ sung API còn thiếu cho FE
builder.Services.AddScoped<IPasswordResetService, PasswordResetService>();
builder.Services.AddScoped<IEmailSender, SmtpEmailSender>();
builder.Services.AddScoped<IUserProfileService, UserProfileService>();
builder.Services.AddScoped<IUserDirectoryService, UserDirectoryService>();
builder.Services.AddScoped<IUserAvatarService, UserAvatarService>();
builder.Services.AddSingleton<LoginAttemptTracker>();
builder.Services.AddScoped<IChatNotifier, ChatNotifier>();
builder.Services.AddScoped<IConversationService, ConversationService>();
builder.Services.AddSingleton<IConnectionTracker, ConnectionTracker>();
builder.Services.AddSingleton<IFileStorage, MinioFileStorage>();
builder.Services.AddScoped<IConversationFileService, ConversationFileService>();
builder.Services.AddSingleton<CallSessionTracker>();
builder.Services.AddHostedService<CallTimeoutService>();

// ===== Controllers & Swagger =====
builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

var app = builder.Build();

// ===== Migrate + Seed khi khởi động =====
// Migrate: luôn chạy ở Development; ở môi trường khác chỉ chạy khi Database:AutoMigrate=true.
// Seed: chỉ chạy khi Seed:Enabled=true (dữ liệu demo, chạy lặp không tạo trùng).
var seedEnabled = app.Configuration.GetValue<bool>("Seed:Enabled");
var autoMigrate = app.Environment.IsDevelopment() || app.Configuration.GetValue<bool>("Database:AutoMigrate");
if (autoMigrate || seedEnabled)
{
    using var scope = app.Services.CreateScope();
    var startupLogger = scope.ServiceProvider.GetRequiredService<ILogger<Program>>();
    try
    {
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        if (autoMigrate)
            await db.Database.MigrateAsync();
        if (seedEnabled)
            await DevelopmentDataSeeder.SeedAsync(
                db,
                scope.ServiceProvider.GetRequiredService<IFileStorage>(),
                startupLogger);
    }
    catch (Exception ex)
    {
        startupLogger.LogError(ex, "Lỗi khi migrate hoặc seed dữ liệu lúc khởi động.");
    }
}

// ===== HTTP Pipeline =====
app.UseForwardedHeaders();
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint("/swagger/v1/swagger.json", "Connext API v1");
    });
}
else
{
    app.UseExceptionHandler();
}

app.UseCors("Frontend");
app.UseAuthentication();
app.UseMiddleware<MustChangePasswordMiddleware>();
app.UseAuthorization();
app.UseRateLimiter();

app.MapControllers();
app.MapHub<ChatHub>("/hubs/chat");
app.MapGet("/api/health", () => Results.Ok(new { status = "healthy" }));

app.Run();
