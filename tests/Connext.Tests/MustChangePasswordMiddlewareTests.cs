using System.Security.Claims;
using Connext.Api.Services;
using Connext.Data;
using Connext.Data.Entities;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;

namespace Connext.Tests;

public class MustChangePasswordMiddlewareTests
{
    [Fact]
    public async Task InvokeAsync_BlocksAuthenticatedRequestsUntilPasswordIsChanged()
    {
        using var dbContext = CreateContext();
        var user = CreateUser();
        dbContext.Users.Add(user);
        await dbContext.SaveChangesAsync();
        var context = CreateContext(user.Id, HttpMethods.Get, "/api/users/me");
        var nextCalled = false;
        var middleware = new MustChangePasswordMiddleware(_ =>
        {
            nextCalled = true;
            return Task.CompletedTask;
        });

        await middleware.InvokeAsync(context, dbContext);

        Assert.False(nextCalled);
        Assert.Equal(StatusCodes.Status403Forbidden, context.Response.StatusCode);
        Assert.Contains("password_change_required", await ReadResponseAsync(context));
    }

    [Fact]
    public async Task InvokeAsync_AllowsPasswordChangeEndpoint()
    {
        using var dbContext = CreateContext();
        var user = CreateUser();
        dbContext.Users.Add(user);
        await dbContext.SaveChangesAsync();
        var context = CreateContext(user.Id, HttpMethods.Put, "/api/users/me/password");
        var nextCalled = false;
        var middleware = new MustChangePasswordMiddleware(_ =>
        {
            nextCalled = true;
            return Task.CompletedTask;
        });

        await middleware.InvokeAsync(context, dbContext);

        Assert.True(nextCalled);
    }

    private static AppDbContext CreateContext() =>
        new(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options);

    private static DefaultHttpContext CreateContext(Guid userId, string method, string path)
    {
        var context = new DefaultHttpContext();
        context.Request.Method = method;
        context.Request.Path = path;
        context.Response.Body = new MemoryStream();
        context.User = new ClaimsPrincipal(new ClaimsIdentity(
            [new Claim(ClaimTypes.NameIdentifier, userId.ToString())],
            authenticationType: "test"));
        return context;
    }

    private static User CreateUser() => new()
    {
        Id = Guid.NewGuid(),
        PhoneNumber = "+84901234567",
        DisplayName = "Test",
        PasswordHash = "test-hash",
        MustChangePassword = true
    };

    private static async Task<string> ReadResponseAsync(HttpContext context)
    {
        context.Response.Body.Position = 0;
        using var reader = new StreamReader(context.Response.Body);
        return await reader.ReadToEndAsync();
    }
}
