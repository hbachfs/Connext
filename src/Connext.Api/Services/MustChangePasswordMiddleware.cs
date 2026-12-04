using System.Security.Claims;
using Connext.Data;
using Microsoft.EntityFrameworkCore;

namespace Connext.Api.Services;

public class MustChangePasswordMiddleware
{
    private const string PasswordChangePath = "/api/users/me/password";
    private readonly RequestDelegate _next;

    public MustChangePasswordMiddleware(RequestDelegate next)
    {
        _next = next ?? throw new ArgumentNullException(nameof(next));
    }

    public async Task InvokeAsync(HttpContext context, AppDbContext dbContext)
    {
        if (context.User.Identity?.IsAuthenticated == true &&
            Guid.TryParse(context.User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId) &&
            !IsPasswordChangeRequest(context.Request))
        {
            var mustChangePassword = await dbContext.Users
                .AsNoTracking()
                .Where(user => user.Id == userId)
                .Select(user => user.MustChangePassword)
                .SingleOrDefaultAsync(context.RequestAborted);

            if (mustChangePassword)
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                await context.Response.WriteAsJsonAsync(new
                {
                    code = "password_change_required",
                    message = "Bạn cần đổi mật khẩu trước khi tiếp tục."
                }, context.RequestAborted);
                return;
            }
        }

        await _next(context);
    }

    private static bool IsPasswordChangeRequest(HttpRequest request) =>
        HttpMethods.IsPut(request.Method) &&
        string.Equals(
            request.Path.Value?.TrimEnd('/'),
            PasswordChangePath,
            StringComparison.OrdinalIgnoreCase);
}
