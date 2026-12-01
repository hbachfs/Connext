using Connext.Api.Services;
using Connext.Data;
using Connext.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Connext.Tests;

public class UserDirectoryServiceTests
{
    private static int _nextPhoneSuffix;

    [Fact]
    public async Task GetUsersAsync_ExcludesCurrentUserAndReturnsPageMetadata()
    {
        using var context = CreateContext();
        var currentUser = CreateUser("Current User", false);
        var alice = CreateUser("Alice", true);
        var bob = CreateUser("Bob", false);
        var carol = CreateUser("Carol", true);
        context.Users.AddRange(currentUser, alice, bob, carol);
        await context.SaveChangesAsync();

        var result = await new UserDirectoryService(context)
            .GetUsersAsync(currentUser.Id, page: 1, pageSize: 2, search: null);

        Assert.Equal(1, result.Page);
        Assert.Equal(2, result.PageSize);
        Assert.Equal(3, result.TotalCount);
        Assert.Collection(result.Items,
            item =>
            {
                Assert.Equal(alice.Id, item.Id);
                Assert.True(item.IsOnline);
            },
            item =>
            {
                Assert.Equal(bob.Id, item.Id);
                Assert.False(item.IsOnline);
            });
    }

    [Fact]
    public async Task GetUsersAsync_FiltersByDisplayName()
    {
        using var context = CreateContext();
        var currentUser = CreateUser("Current User", false);
        var alice = CreateUser("Alice Example", true, "+84901234567");
        var bob = CreateUser("Bob Example", false);
        context.Users.AddRange(currentUser, alice, bob);
        await context.SaveChangesAsync();

        var result = await new UserDirectoryService(context)
            .GetUsersAsync(currentUser.Id, page: 1, pageSize: 20, search: " Alice ");

        var item = Assert.Single(result.Items);
        Assert.Equal(alice.Id, item.Id);
        Assert.Equal(1, result.TotalCount);

        var phoneResult = await new UserDirectoryService(context)
            .GetUsersAsync(currentUser.Id, page: 1, pageSize: 20, search: "0901234567");
        Assert.Equal(alice.Id, Assert.Single(phoneResult.Items).Id);
    }

    private static AppDbContext CreateContext() =>
        new(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options);

    private static User CreateUser(string displayName, bool isOnline, string? phoneNumber = null) => new()
    {
        Id = Guid.NewGuid(),
        PhoneNumber = phoneNumber ?? $"+849{Interlocked.Increment(ref _nextPhoneSuffix):D9}",
        DisplayName = displayName,
        PasswordHash = "test-hash",
        IsOnline = isOnline
    };
}
