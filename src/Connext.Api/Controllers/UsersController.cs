using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Connext.Api.Services;
using Connext.Shared.DTOs.Auth;
using Connext.Shared.DTOs.Users;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Connext.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/users")]
public class UsersController : ControllerBase
{
    private readonly IUserProfileService _profileService;
    private readonly IUserDirectoryService _directoryService;

    public UsersController(
        IUserProfileService profileService,
        IUserDirectoryService directoryService)
    {
        _profileService = profileService;
        _directoryService = directoryService;
    }

    private Guid CurrentUserId => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpGet]
    public async Task<ActionResult<UserDirectoryPageDto>> GetUsers(
        [FromQuery, Range(1, int.MaxValue)] int page = 1,
        [FromQuery, Range(1, 100)] int pageSize = 20,
        [FromQuery] string? search = null)
    {
        var result = await _directoryService.GetUsersAsync(CurrentUserId, page, pageSize, search);
        return Ok(result);
    }

    [HttpGet("me")]
    public async Task<IActionResult> GetMe()
    {
        var profile = await _profileService.GetAsync(CurrentUserId);
        return profile is null ? NotFound() : Ok(profile);
    }

    [HttpPut("me")]
    public async Task<IActionResult> UpdateMe([FromBody] UpdateProfileRequestDto request)
    {
        try
        {
            var profile = await _profileService.UpdateAsync(CurrentUserId, request);
            return profile is null ? NotFound() : Ok(profile);
        }
        catch (InvalidOperationException exception)
        {
            return Conflict(new { message = exception.Message });
        }
    }

    [HttpPut("me/password")]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequestDto request)
    {
        var changed = await _profileService.ChangePasswordAsync(CurrentUserId, request);
        return changed
            ? NoContent()
            : BadRequest(new { message = "Mật khẩu hiện tại không chính xác." });
    }
}
