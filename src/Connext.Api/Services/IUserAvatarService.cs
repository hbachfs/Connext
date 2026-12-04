namespace Connext.Api.Services;

public interface IUserAvatarService
{
    Task<string?> UploadAsync(Guid userId, IFormFile file, CancellationToken cancellationToken);
    Task<UserAvatarDownloadInfo?> GetDownloadInfoAsync(Guid userId, string fileName);
    Task DownloadAsync(Guid userId, string fileName, Stream destination, CancellationToken cancellationToken);
}

public sealed record UserAvatarDownloadInfo(string ContentType);
