using Connext.Data;
using Microsoft.EntityFrameworkCore;

namespace Connext.Api.Services;

public sealed class UserAvatarService : IUserAvatarService
{
    public const long MaxFileBytes = 5L * 1024 * 1024;
    public const long MaxRequestBytes = MaxFileBytes + 1024 * 1024;

    private static readonly IReadOnlyDictionary<string, string> ImageContentTypes =
        new Dictionary<string, string>(StringComparer.Ordinal)
        {
            [".jpg"] = "image/jpeg",
            [".jpeg"] = "image/jpeg",
            [".png"] = "image/png",
            [".gif"] = "image/gif",
            [".webp"] = "image/webp"
        };

    private readonly AppDbContext _context;
    private readonly IFileStorage _fileStorage;

    public UserAvatarService(AppDbContext context, IFileStorage fileStorage)
    {
        _context = context;
        _fileStorage = fileStorage;
    }

    public async Task<string?> UploadAsync(Guid userId, IFormFile file, CancellationToken cancellationToken)
    {
        if (file is null || file.Length <= 0)
            throw new UserAvatarValidationException("Ảnh đại diện tải lên đang trống.");
        if (file.Length > MaxFileBytes)
            throw new UserAvatarValidationException("Ảnh đại diện không được vượt quá 5 MB.");

        var extension = Path.GetExtension(Path.GetFileName(file.FileName)).ToLowerInvariant();
        if (!ImageContentTypes.TryGetValue(extension, out var contentType))
            throw new UserAvatarValidationException("Chỉ chấp nhận ảnh JPG, PNG, GIF hoặc WEBP.");

        await using var content = file.OpenReadStream();
        if (!await HasValidSignatureAsync(content, extension, cancellationToken))
            throw new UserAvatarValidationException("Nội dung ảnh không khớp với phần mở rộng được khai báo.");
        content.Position = 0;

        var user = await _context.Users.FindAsync([userId], cancellationToken);
        if (user is null)
            return null;

        var fileName = $"{Guid.NewGuid():N}{extension}";
        var objectKey = GetObjectKey(userId, fileName);
        var avatarUrl = GetAvatarUrl(userId, fileName);
        await _fileStorage.UploadAsync(objectKey, content, file.Length, contentType, cancellationToken);
        user.AvatarUrl = avatarUrl;
        try
        {
            await _context.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            await _fileStorage.DeleteAsync(objectKey, cancellationToken);
            throw;
        }

        return avatarUrl;
    }

    public async Task<UserAvatarDownloadInfo?> GetDownloadInfoAsync(Guid userId, string fileName)
    {
        if (!TryGetContentType(fileName, out var contentType))
            return null;

        var avatarUrl = GetAvatarUrl(userId, fileName);
        var currentAvatarUrl = await _context.Users
            .Where(user => user.Id == userId)
            .Select(user => user.AvatarUrl)
            .FirstOrDefaultAsync();
        return string.Equals(currentAvatarUrl, avatarUrl, StringComparison.Ordinal)
            ? new UserAvatarDownloadInfo(contentType)
            : null;
    }

    public async Task DownloadAsync(
        Guid userId,
        string fileName,
        Stream destination,
        CancellationToken cancellationToken)
    {
        if (await GetDownloadInfoAsync(userId, fileName) is null)
            throw new FileNotFoundException("Không tìm thấy ảnh đại diện.");

        await _fileStorage.DownloadAsync(GetObjectKey(userId, fileName), destination, cancellationToken);
    }

    private static string GetAvatarUrl(Guid userId, string fileName) =>
        $"/api/users/{userId}/avatar/{fileName}";

    private static string GetObjectKey(Guid userId, string fileName) =>
        $"users/{userId:N}/avatars/{fileName}";

    private static bool TryGetContentType(string fileName, out string contentType)
    {
        var safeFileName = Path.GetFileName(fileName);
        var extension = Path.GetExtension(safeFileName).ToLowerInvariant();
        if (safeFileName != fileName ||
            !Guid.TryParseExact(Path.GetFileNameWithoutExtension(safeFileName), "N", out _) ||
            !ImageContentTypes.TryGetValue(extension, out contentType!))
        {
            contentType = string.Empty;
            return false;
        }

        return true;
    }

    private static async Task<bool> HasValidSignatureAsync(
        Stream stream,
        string extension,
        CancellationToken cancellationToken)
    {
        var header = new byte[12];
        var bytesRead = await stream.ReadAsync(header, cancellationToken);
        return extension switch
        {
            ".jpg" or ".jpeg" => bytesRead >= 3 &&
                header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF,
            ".png" => bytesRead >= 8 &&
                header[0] == 137 && header[1] == 80 && header[2] == 78 && header[3] == 71 &&
                header[4] == 13 && header[5] == 10 && header[6] == 26 && header[7] == 10,
            ".gif" => bytesRead >= 6 &&
                System.Text.Encoding.ASCII.GetString(header, 0, 6) is "GIF87a" or "GIF89a",
            ".webp" => bytesRead >= 12 &&
                System.Text.Encoding.ASCII.GetString(header, 0, 4) == "RIFF" &&
                System.Text.Encoding.ASCII.GetString(header, 8, 4) == "WEBP",
            _ => false
        };
    }
}
