using System.ComponentModel.DataAnnotations;

namespace Connext.Shared.DTOs.Conversations;

// DTO cho các API bổ sung cho FE (trước đây FE còn TODO)

public class EditMessageDto
{
    [Required]
    [StringLength(2000, MinimumLength = 1)]
    public string Content { get; set; } = string.Empty;
}

public class ConversationMemberDto
{
    public Guid UserId { get; set; }
    public string DisplayName { get; set; } = string.Empty;
    public string? AvatarUrl { get; set; }
    public string Role { get; set; } = "Member";
    // Người tạo nhóm (chủ nhóm): chỉ người này được thêm/xóa thành viên và giải tán nhóm
    public bool IsOwner { get; set; }
    public bool IsOnline { get; set; }
    public DateTime JoinedAt { get; set; }
}

public class GlobalMessageSearchResultDto
{
    public Guid ConversationId { get; set; }
    public string ConversationName { get; set; } = string.Empty;
    public bool IsGroup { get; set; }
    public Guid MessageId { get; set; }
    public Guid SenderId { get; set; }
    public string SenderDisplayName { get; set; } = string.Empty;
    public string Content { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
}
