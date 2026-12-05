using System.ComponentModel.DataAnnotations;

namespace Connext.Shared.DTOs.Auth;

// DTO cho các API tài khoản bổ sung cho FE (trước đây FE còn TODO)

public class UserSessionDto
{
    public Guid Id { get; set; }
    public string DeviceName { get; set; } = string.Empty;
    public string? IpAddress { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime LastActiveAt { get; set; }
    public bool Current { get; set; }
}

public class PrivacySettingsDto
{
    [Required]
    [RegularExpression("Everyone|Friends|Nobody")]
    public string OnlineVisibility { get; set; } = "Everyone";

    [Required]
    [RegularExpression("Everyone|Friends|Nobody")]
    public string WhoCanMessage { get; set; } = "Everyone";

    [Required]
    [RegularExpression("Everyone|Friends|Nobody")]
    public string WhoCanCall { get; set; } = "Everyone";
}

public class DeleteAccountRequestDto
{
    [Required]
    public string CurrentPassword { get; set; } = string.Empty;
}
