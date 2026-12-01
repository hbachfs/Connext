using Connext.Shared.DTOs.Auth;

namespace Connext.Api.Services;

public interface IAuthService
{
    Task<RegisterResponseDto> RegisterAsync(RegisterRequestDto request);
    Task<AuthResponseDto?> LoginAsync(LoginRequestDto request);
    Task LogoutAsync(Guid userId);
}
