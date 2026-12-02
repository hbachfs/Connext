using Connext.Api.Services;
using Connext.Data;
using Connext.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

namespace Connext.Tests;

public class DevelopmentDataSeederTests
{
    [Fact]
    public async Task SeedAsync_CreatesDemoDataAndIsIdempotent()
    {
        using var context = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options);
        var fileStorage = new TestFileStorage();

        await DevelopmentDataSeeder.SeedAsync(context, fileStorage, NullLogger.Instance);
        await DevelopmentDataSeeder.SeedAsync(context, fileStorage, NullLogger.Instance);

        var users = await context.Users.ToListAsync();
        Assert.Equal(6, users.Count);
        Assert.All(users, user =>
        {
            Assert.NotNull(user.Email);
            Assert.True(BCrypt.Net.BCrypt.Verify(DevelopmentDataSeeder.DemoPassword, user.PasswordHash));
            Assert.False(user.MustChangePassword);
        });
        Assert.Equal(4, await context.Friendships.CountAsync(friendship =>
            friendship.Status == FriendshipStatus.Accepted));
        Assert.Equal(1, await context.Friendships.CountAsync(friendship =>
            friendship.Status == FriendshipStatus.Pending));
        Assert.Equal(1, await context.UserBlocks.CountAsync());
        Assert.Equal(2, await context.Conversations.CountAsync());
        Assert.Equal(60, await context.Messages.CountAsync());
        Assert.Equal(2, await context.MediaAssets.CountAsync());
        Assert.Equal(2, fileStorage.UploadedObjects.Count);
        Assert.Contains(fileStorage.UploadedObjects.Values, bytes =>
            bytes.Length > 8 && bytes[0] == 137 && bytes[1] == 80);
        Assert.Contains(fileStorage.UploadedObjects.Values, bytes =>
            System.Text.Encoding.UTF8.GetString(bytes).Contains("Connext demo file"));
    }

    private sealed class TestFileStorage : IFileStorage
    {
        public Dictionary<string, byte[]> UploadedObjects { get; } = [];

        public async Task UploadAsync(
            string objectKey,
            Stream content,
            long size,
            string contentType,
            CancellationToken cancellationToken)
        {
            using var buffer = new MemoryStream();
            await content.CopyToAsync(buffer, cancellationToken);
            UploadedObjects[objectKey] = buffer.ToArray();
        }

        public Task DownloadAsync(string objectKey, Stream destination, CancellationToken cancellationToken)
        {
            var content = UploadedObjects[objectKey];
            return destination.WriteAsync(content, cancellationToken).AsTask();
        }

        public Task DeleteAsync(string objectKey, CancellationToken cancellationToken)
        {
            UploadedObjects.Remove(objectKey);
            return Task.CompletedTask;
        }
    }
}
