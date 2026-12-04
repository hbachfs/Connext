using Connext.Api.Services;
using Connext.Data;
using Connext.Data.Entities;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;

namespace Connext.Tests;

public class UserAvatarServiceTests
{
    [Fact]
    public async Task UploadAsync_StoresValidatedImageAndOnlyServesCurrentAvatar()
    {
        using var context = CreateContext();
        var user = CreateUser();
        context.Users.Add(user);
        await context.SaveChangesAsync();
        var storage = new TestFileStorage();
        var service = new UserAvatarService(context, storage);
        var png = CreateFile("avatar.png", [137, 80, 78, 71, 13, 10, 26, 10, 0]);

        var avatarUrl = await service.UploadAsync(user.Id, png, CancellationToken.None);
        Assert.NotNull(avatarUrl);
        var fileName = Path.GetFileName(avatarUrl);
        Assert.NotNull(fileName);
        var downloadInfo = await service.GetDownloadInfoAsync(user.Id, fileName);
        var destination = new MemoryStream();
        await service.DownloadAsync(user.Id, fileName, destination, CancellationToken.None);

        Assert.Equal(avatarUrl, user.AvatarUrl);
        Assert.StartsWith($"/api/users/{user.Id}/avatar/", avatarUrl);
        Assert.Equal("image/png", storage.ContentType);
        Assert.Equal("image/png", downloadInfo!.ContentType);
        Assert.Equal(storage.UploadedBytes, destination.ToArray());
        Assert.Null(await service.GetDownloadInfoAsync(Guid.NewGuid(), fileName));
        Assert.Null(await service.GetDownloadInfoAsync(user.Id, $"{Guid.NewGuid():N}.png"));
    }

    [Fact]
    public async Task UploadAsync_RejectsUnsupportedAndMismatchedImagesBeforeStorage()
    {
        using var context = CreateContext();
        var user = CreateUser();
        context.Users.Add(user);
        await context.SaveChangesAsync();
        var storage = new TestFileStorage();
        var service = new UserAvatarService(context, storage);

        await Assert.ThrowsAsync<UserAvatarValidationException>(() =>
            service.UploadAsync(user.Id, CreateFile("avatar.svg", [60, 115, 118, 103]), CancellationToken.None));
        await Assert.ThrowsAsync<UserAvatarValidationException>(() =>
            service.UploadAsync(user.Id, CreateFile("avatar.png", [1, 2, 3]), CancellationToken.None));
        await Assert.ThrowsAsync<UserAvatarValidationException>(() =>
            service.UploadAsync(
                user.Id,
                new TestFormFile("large.png", UserAvatarService.MaxFileBytes + 1),
                CancellationToken.None));

        Assert.Null(storage.ContentType);
        Assert.Null(user.AvatarUrl);
    }

    private static AppDbContext CreateContext() =>
        new(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options);

    private static User CreateUser() => new()
    {
        Id = Guid.NewGuid(),
        PhoneNumber = Guid.NewGuid().ToString("N")[..20],
        DisplayName = "Avatar test",
        PasswordHash = "test"
    };

    private static IFormFile CreateFile(string fileName, byte[] bytes)
    {
        var stream = new MemoryStream(bytes);
        return new FormFile(stream, 0, stream.Length, "file", fileName)
        {
            Headers = new HeaderDictionary(),
            ContentType = "image/png"
        };
    }

    private sealed class TestFileStorage : IFileStorage
    {
        public string? ContentType { get; private set; }
        public byte[] UploadedBytes { get; private set; } = [];

        public async Task UploadAsync(
            string objectKey,
            Stream content,
            long size,
            string contentType,
            CancellationToken cancellationToken)
        {
            ContentType = contentType;
            using var buffer = new MemoryStream();
            await content.CopyToAsync(buffer, cancellationToken);
            UploadedBytes = buffer.ToArray();
        }

        public Task DownloadAsync(string objectKey, Stream destination, CancellationToken cancellationToken) =>
            destination.WriteAsync(UploadedBytes, cancellationToken).AsTask();

        public Task DeleteAsync(string objectKey, CancellationToken cancellationToken) =>
            Task.CompletedTask;
    }

    private sealed class TestFormFile(string fileName, long length) : IFormFile
    {
        public string ContentDisposition => string.Empty;
        public string ContentType => "image/png";
        public IHeaderDictionary Headers { get; } = new HeaderDictionary();
        public long Length => length;
        public string Name => "file";
        public string FileName => fileName;
        public void CopyTo(Stream target) => OpenReadStream().CopyTo(target);
        public Task CopyToAsync(Stream target, CancellationToken cancellationToken = default) =>
            OpenReadStream().CopyToAsync(target, cancellationToken);
        public Stream OpenReadStream() => new MemoryStream([1, 2, 3]);
    }
}
