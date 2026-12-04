namespace Connext.Shared.DTOs.Users;

public class UserDirectoryItemDto
{
    public Guid Id { get; set; }
    public string DisplayName { get; set; } = string.Empty;
    public string? AvatarUrl { get; set; }
    public bool IsOnline { get; set; }
}

public class UserDirectoryPageDto
{
    public IReadOnlyList<UserDirectoryItemDto> Items { get; set; } = [];
    public int Page { get; set; }
    public int PageSize { get; set; }
    public int TotalCount { get; set; }
}
