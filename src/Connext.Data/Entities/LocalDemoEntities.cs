namespace Connext.Data.Entities;

// Bảng bổ sung cho các API FE còn thiếu: ẩn tin phía mình, phiên đăng nhập, quyền riêng tư.

// Tin nhắn người dùng đã "xóa ở phía mình" (người khác vẫn thấy)
public class MessageHide
{
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public Guid MessageId { get; set; }
    public Message Message { get; set; } = null!;
    public DateTime HiddenAt { get; set; } = DateTime.UtcNow;
}

// Một lần đăng nhập (một thiết bị/trình duyệt). Token JWT mang claim "sid" = Id phiên.
public class UserSession
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public string DeviceName { get; set; } = string.Empty;
    public string? IpAddress { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime LastActiveAt { get; set; } = DateTime.UtcNow;
    public DateTime? RevokedAt { get; set; }
}

// Cài đặt quyền riêng tư: Everyone | Friends | Nobody
public class UserPrivacySetting
{
    public Guid UserId { get; set; }
    public User User { get; set; } = null!;
    public string OnlineVisibility { get; set; } = "Everyone";
    public string WhoCanMessage { get; set; } = "Everyone";
    public string WhoCanCall { get; set; } = "Everyone";
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
