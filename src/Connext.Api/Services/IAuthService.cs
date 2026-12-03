using Connext.Shared.DTOs.Auth;

namespace Connext.Api.Services;

public interface IAuthService
{
    Task<RegisterResult> RegisterAsync(RegisterRequestDto req);
    Task<AuthResponseDto?> LoginAsync(LoginRequestDto req);
}