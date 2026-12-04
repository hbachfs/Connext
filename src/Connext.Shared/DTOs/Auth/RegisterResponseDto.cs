namespace Connext.Shared.DTOs.Auth;

public class RegisterResponseDto
{
    public string PhoneNumber { get; set; } = string.Empty;
    public bool InitialPasswordSentByEmail { get; set; }
    public string Message { get; set; } = string.Empty;
}
