namespace Connext.Shared.Chat;

public class UserListItemDto
{
    public Guid Id { get; set; }
    public string FullName { get; set; } = "";
    public string? AvatarUrl { get; set; }
    public bool IsOnline { get; set; }
}