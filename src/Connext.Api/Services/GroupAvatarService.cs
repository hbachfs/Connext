using Connext.Data;
using Microsoft.EntityFrameworkCore;

namespace Connext.Api.Services;

// Ảnh nhóm tải lên từ máy. Lưu trong MinIO, xem qua API có kiểm tra thành viên.
public interface IGroupAvatarService
{
    Task<string> UploadAsync(Guid userId, Guid conversationId, IFormFile file, CancellationToken cancellationToken);
    Task<(string ObjectKey, string ContentType)?> GetDownloadInfoAsync(Guid userId, Guid conversationId, string fileName);
    Task DownloadAsync(string objectKey, Stream destination, CancellationToken cancellationToken);
}

public class GroupAvatarService : IGroupAvatarService
{
    public const long MaxFileBytes = 5L * 1024 * 1024;

    private static readonly Dictionary<string, string> ContentTypes = new(StringComparer.Ordinal)
    {
        [".jpg"] = "image/jpeg",
        [".jpeg"] = "image/jpeg",
        [".png"] = "image/png",
        [".gif"] = "image/gif",
        [".webp"] = "image/webp"
    };

    private readonly AppDbContext _context;
    private readonly IFileStorage _fileStorage;
    private readonly IConversationService _conversationService;

    public GroupAvatarService(AppDbContext context, IFileStorage fileStorage, IConversationService conversationService)
    {
        _context = context;
        _fileStorage = fileStorage;
        _conversationService = conversationService;
    }

    public async Task<string> UploadAsync(
        Guid userId, Guid conversationId, IFormFile file, CancellationToken cancellationToken)
    {
        if (file is null || file.Length <= 0)
            throw new InvalidOperationException("Ảnh nhóm tải lên đang trống.");
        if (file.Length > MaxFileBytes)
            throw new InvalidOperationException("Ảnh nhóm không được vượt quá 5 MB.");
        var extension = Path.GetExtension(Path.GetFileName(file.FileName)).ToLowerInvariant();
        if (!ContentTypes.TryGetValue(extension, out var contentType))
            throw new InvalidOperationException("Chỉ chấp nhận ảnh JPG, PNG, GIF hoặc WEBP.");

        await using var content = file.OpenReadStream();
        if (!await HasValidSignatureAsync(content, extension, cancellationToken))
            throw new InvalidOperationException("Nội dung ảnh không khớp với phần mở rộng được khai báo.");
        content.Position = 0;

        var fileName = $"{Guid.NewGuid():N}{extension}";
        var avatarUrl = $"/api/conversations/{conversationId}/avatar/{fileName}";
        await _fileStorage.UploadAsync(ObjectKey(conversationId, fileName), content, file.Length, contentType, cancellationToken);
        // Kiểm tra quyền quản trị, lưu và báo realtime "GroupAvatarUpdated" như API cũ
        await _conversationService.SetGroupAvatarAsync(userId, conversationId, avatarUrl);
        return avatarUrl;
    }

    public async Task<(string ObjectKey, string ContentType)?> GetDownloadInfoAsync(
        Guid userId, Guid conversationId, string fileName)
    {
        var extension = Path.GetExtension(fileName).ToLowerInvariant();
        if (fileName != Path.GetFileName(fileName) || !ContentTypes.TryGetValue(extension, out var contentType))
            return null;
        var isMember = await _context.ConversationMembers.AnyAsync(member =>
            member.ConversationId == conversationId && member.UserId == userId);
        return isMember ? (ObjectKey(conversationId, fileName), contentType) : null;
    }

    public Task DownloadAsync(string objectKey, Stream destination, CancellationToken cancellationToken) =>
        _fileStorage.DownloadAsync(objectKey, destination, cancellationToken);

    private static string ObjectKey(Guid conversationId, string fileName) =>
        $"group-avatars/{conversationId:N}/{fileName}";

    private static async Task<bool> HasValidSignatureAsync(Stream stream, string extension, CancellationToken cancellationToken)
    {
        var header = new byte[12];
        var read = await stream.ReadAsync(header, cancellationToken);
        return extension switch
        {
            ".jpg" or ".jpeg" => read >= 3 && header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF,
            ".png" => read >= 8 && header[0] == 0x89 && header[1] == 0x50 && header[2] == 0x4E && header[3] == 0x47,
            ".gif" => read >= 6 && header[0] == 0x47 && header[1] == 0x49 && header[2] == 0x46,
            ".webp" => read >= 12 && header[0] == 0x52 && header[1] == 0x49 && header[2] == 0x46 && header[3] == 0x46 &&
                       header[8] == 0x57 && header[9] == 0x45 && header[10] == 0x42 && header[11] == 0x50,
            _ => false
        };
    }
}
