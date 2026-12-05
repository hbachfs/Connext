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
    private readonly IUserAvatarService _avatarService;

    public UsersController(
        IUserProfileService profileService,
        IUserDirectoryService directoryService,
        IUserAvatarService avatarService)
    {
        _profileService = profileService;
        _directoryService = directoryService;
        _avatarService = avatarService;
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

    [HttpPut("me/avatar")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(UserAvatarService.MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = UserAvatarService.MaxRequestBytes)]
    public async Task<IActionResult> UploadAvatar(IFormFile file, CancellationToken cancellationToken)
    {
        try
        {
            var avatarUrl = await _avatarService.UploadAsync(CurrentUserId, file, cancellationToken);
            return avatarUrl is null ? NotFound() : Ok(new { avatarUrl });
        }
        catch (UserAvatarValidationException exception)
        {
            return BadRequest(new { message = exception.Message });
        }
    }

    [HttpGet("{userId:guid}/avatar/{fileName}")]
    public async Task<IActionResult> GetAvatar(
        Guid userId,
        string fileName,
        CancellationToken cancellationToken)
    {
        var avatar = await _avatarService.GetDownloadInfoAsync(userId, fileName);
        if (avatar is null)
            return NotFound();

        Response.ContentType = avatar.ContentType;
        Response.Headers.XContentTypeOptions = "nosniff";
        Response.Headers.CacheControl = "private, no-store";
        await _avatarService.DownloadAsync(userId, fileName, Response.Body, cancellationToken);
        return new EmptyResult();
    }

    [HttpPut("me/password")]
    public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordRequestDto request)
    {
        var changed = await _profileService.ChangePasswordAsync(CurrentUserId, request);
        return changed
            ? NoContent()
            : BadRequest(new { message = "Mật khẩu hiện tại không chính xác." });
    }

    // ===== API bổ sung cho FE (trước đây FE còn TODO) =====
    [HttpGet("me/sessions")]
    public async Task<IActionResult> GetSessions([FromServices] IUserAccountService accounts)
    {
        Guid? currentSessionId = Guid.TryParse(
            User.FindFirstValue(UserAccountService.SessionClaimType), out var sid) ? sid : null;
        return Ok(await accounts.GetSessionsAsync(CurrentUserId, currentSessionId));
    }

    [HttpDelete("me/sessions/{sessionId:guid}")]
    public async Task<IActionResult> RevokeSession(Guid sessionId, [FromServices] IUserAccountService accounts)
    {
        return await accounts.RevokeSessionAsync(CurrentUserId, sessionId)
            ? NoContent()
            : NotFound(new { message = "Không tìm thấy phiên đăng nhập." });
    }

    [HttpGet("me/privacy")]
    public async Task<IActionResult> GetPrivacy([FromServices] IUserAccountService accounts) =>
        Ok(await accounts.GetPrivacyAsync(CurrentUserId));

    [HttpPut("me/privacy")]
    public async Task<IActionResult> UpdatePrivacy(
        [FromBody] PrivacySettingsDto request, [FromServices] IUserAccountService accounts) =>
        Ok(await accounts.UpdatePrivacyAsync(CurrentUserId, request));

    [HttpDelete("me")]
    public async Task<IActionResult> DeleteAccount(
        [FromBody] DeleteAccountRequestDto request, [FromServices] IUserAccountService accounts)
    {
        return await accounts.DeleteAccountAsync(CurrentUserId, request.CurrentPassword)
            ? NoContent()
            : BadRequest(new { message = "Mật khẩu hiện tại không chính xác." });
    }
}
