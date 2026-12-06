using System.Security.Claims;
using System.Net.Http.Headers;
using Connext.Api.Services;
using Connext.Data.Entities;
using Connext.Shared.DTOs.Conversations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Connext.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/[controller]")]
public class ConversationsController : ControllerBase
{
    private readonly IConversationService _conversationService;
    private readonly IConversationFileService _fileService;

    public ConversationsController(
        IConversationService conversationService,
        IConversationFileService fileService)
    {
        _conversationService = conversationService;
        _fileService = fileService;
    }

    private Guid CurrentUserId => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpGet]
    public async Task<IActionResult> GetConversations() =>
        Ok(await _conversationService.GetConversationsAsync(CurrentUserId));

    [HttpPost("groups")]
    public async Task<IActionResult> CreateGroup([FromBody] CreateGroupConversationDto request)
    {
        try
        {
            var conversation = await _conversationService.CreateGroupAsync(CurrentUserId, request);
            return CreatedAtAction(nameof(GetConversations), conversation);
        }
        catch (InvalidOperationException exception)
        {
            return BadRequest(new { message = exception.Message });
        }
    }

    [HttpPost("{conversationId:guid}/polls")]
    public async Task<IActionResult> CreatePoll(Guid conversationId, [FromBody] CreatePollDto request)
    {
        try
        {
            var poll = await _conversationService.CreatePollAsync(CurrentUserId, conversationId, request);
            return CreatedAtAction(nameof(GetPoll), new { conversationId, pollId = poll.Id }, poll);
        }
        catch (InvalidOperationException exception)
        {
            return BadRequest(new { message = exception.Message });
        }
    }

    [HttpGet("{conversationId:guid}/polls/{pollId:guid}")]
    public async Task<IActionResult> GetPoll(Guid conversationId, Guid pollId)
    {
        try
        {
            return Ok(await _conversationService.GetPollAsync(CurrentUserId, conversationId, pollId));
        }
        catch (InvalidOperationException)
        {
            return NotFound();
        }
    }

    [HttpPost("{conversationId:guid}/polls/{pollId:guid}/vote")]
    public async Task<IActionResult> VotePoll(
        Guid conversationId,
        Guid pollId,
        [FromBody] CastPollVoteDto request)
    {
        try
        {
            return Ok(await _conversationService.VotePollAsync(
                CurrentUserId, conversationId, pollId, request.OptionId));
        }
        catch (InvalidOperationException exception)
        {
            return BadRequest(new { message = exception.Message });
        }
    }

        [HttpPost("direct/{friendId:guid}")]
        public async Task<IActionResult> CreateDirect(Guid friendId)
        {
            try
            {
                var conversation = await _conversationService.CreateDirectAsync(CurrentUserId, friendId);
                return Ok(conversation);
            }
            catch (InvalidOperationException exception)
            {
                return BadRequest(new { message = exception.Message });
            }
        }

        [HttpPost("{conversationId:guid}/members")]
        public async Task<IActionResult> AddMember(Guid conversationId, [FromBody] AddConversationMemberDto request)
        {
            try { await _conversationService.AddMemberAsync(CurrentUserId, conversationId, request.UserId); return NoContent(); }
            catch (UnauthorizedAccessException exception) { return StatusCode(StatusCodes.Status403Forbidden, new { message = exception.Message }); }
            catch (InvalidOperationException exception) { return BadRequest(new { message = exception.Message }); }
        }

        [HttpDelete("{conversationId:guid}/members/{memberId:guid}")]
        public async Task<IActionResult> RemoveMember(Guid conversationId, Guid memberId)
        {
            try { await _conversationService.RemoveMemberAsync(CurrentUserId, conversationId, memberId); return NoContent(); }
            catch (UnauthorizedAccessException exception) { return StatusCode(StatusCodes.Status403Forbidden, new { message = exception.Message }); }
            catch (InvalidOperationException exception) { return BadRequest(new { message = exception.Message }); }
        }

        [HttpDelete("{conversationId:guid}")]
        public async Task<IActionResult> DeleteGroup(Guid conversationId)
        {
            try
            {
                await _conversationService.DeleteGroupAsync(CurrentUserId, conversationId);
                return NoContent();
            }
            catch (UnauthorizedAccessException exception)
            {
                return StatusCode(StatusCodes.Status403Forbidden, new { message = exception.Message });
            }
            catch (InvalidOperationException exception)
            {
                return NotFound(new { message = exception.Message });
            }
        }

        [HttpPost("{conversationId:guid}/leave")]
        public async Task<IActionResult> LeaveGroup(Guid conversationId)
        {
            try { await _conversationService.LeaveGroupAsync(CurrentUserId, conversationId); return NoContent(); }
            catch (InvalidOperationException exception) { return BadRequest(new { message = exception.Message }); }
        }

        [HttpPut("{conversationId:guid}")]
        public async Task<IActionResult> RenameGroup(Guid conversationId, [FromBody] RenameConversationDto request)
        {
            try { await _conversationService.RenameGroupAsync(CurrentUserId, conversationId, request.Name); return NoContent(); }
            catch (InvalidOperationException exception) { return BadRequest(new { message = exception.Message }); }
        }

        [HttpPut("{conversationId:guid}/avatar")]
        public async Task<IActionResult> SetGroupAvatar(Guid conversationId, [FromBody] UpdateGroupAvatarDto request)
        {
            try { await _conversationService.SetGroupAvatarAsync(CurrentUserId, conversationId, request.AvatarUrl); return NoContent(); }
            catch (InvalidOperationException exception) { return BadRequest(new { message = exception.Message }); }
        }

        [HttpPut("{conversationId:guid}/members/{memberId:guid}/role")]
        public async Task<IActionResult> ChangeMemberRole(Guid conversationId, Guid memberId, [FromBody] ChangeMemberRoleDto request)
        {
            try { await _conversationService.ChangeMemberRoleAsync(CurrentUserId, conversationId, memberId, request.Role); return NoContent(); }
            catch (InvalidOperationException exception) { return BadRequest(new { message = exception.Message }); }
        }

        // ===== API bổ sung cho FE (trước đây FE còn TODO) =====
        [HttpPut("{conversationId:guid}/avatar/upload")]
        [Consumes("multipart/form-data")]
        [RequestSizeLimit(GroupAvatarService.MaxFileBytes + 1024 * 1024)]
        public async Task<IActionResult> UploadGroupAvatar(
            Guid conversationId, IFormFile file, [FromServices] IGroupAvatarService groupAvatars,
            CancellationToken cancellationToken)
        {
            try { return Ok(new { avatarUrl = await groupAvatars.UploadAsync(CurrentUserId, conversationId, file, cancellationToken) }); }
            catch (InvalidOperationException exception) { return BadRequest(new { message = exception.Message }); }
        }

        [HttpGet("{conversationId:guid}/avatar/{fileName}")]
        public async Task<IActionResult> GetGroupAvatar(
            Guid conversationId, string fileName, [FromServices] IGroupAvatarService groupAvatars,
            CancellationToken cancellationToken)
        {
            var info = await groupAvatars.GetDownloadInfoAsync(CurrentUserId, conversationId, fileName);
            if (info is null)
                return NotFound();
            Response.ContentType = info.Value.ContentType;
            Response.Headers.CacheControl = "private, no-store";
            await groupAvatars.DownloadAsync(info.Value.ObjectKey, Response.Body, cancellationToken);
            return new EmptyResult();
        }

        [HttpPut("{conversationId:guid}/messages/{messageId:guid}")]
        public async Task<IActionResult> EditMessage(
            Guid conversationId, Guid messageId, [FromBody] EditMessageDto request,
            [FromServices] IMessageExtrasService extras)
        {
            try { return Ok(await extras.EditMessageAsync(CurrentUserId, conversationId, messageId, request.Content)); }
            catch (InvalidOperationException exception) { return BadRequest(new { message = exception.Message }); }
        }

        [HttpDelete("{conversationId:guid}/messages/{messageId:guid}/for-me")]
        public async Task<IActionResult> HideMessageForMe(
            Guid conversationId, Guid messageId, [FromServices] IMessageExtrasService extras)
        {
            try { await extras.HideMessageAsync(CurrentUserId, conversationId, messageId); return NoContent(); }
            catch (InvalidOperationException exception) { return BadRequest(new { message = exception.Message }); }
        }

        [HttpGet("{conversationId:guid}/messages/search")]
        public async Task<IActionResult> SearchMessages(
            Guid conversationId, [FromQuery] string query, [FromServices] IMessageExtrasService extras)
        {
            try { return Ok(await extras.SearchInConversationAsync(CurrentUserId, conversationId, query)); }
            catch (InvalidOperationException exception) { return BadRequest(new { message = exception.Message }); }
        }

        [HttpGet("{conversationId:guid}/members")]
        public async Task<IActionResult> GetMembers(Guid conversationId, [FromServices] IMessageExtrasService extras)
        {
            try { return Ok(await extras.GetMembersAsync(CurrentUserId, conversationId)); }
            catch (InvalidOperationException exception) { return BadRequest(new { message = exception.Message }); }
        }

        [HttpDelete("{conversationId:guid}/messages/{messageId:guid}")]
        public async Task<IActionResult> RecallMessage(Guid conversationId, Guid messageId)
        {
            try { await _conversationService.RecallMessageAsync(CurrentUserId, conversationId, messageId); return NoContent(); }
            catch (InvalidOperationException exception) { return BadRequest(new { message = exception.Message }); }
        }

        [HttpPost("{conversationId:guid}/messages/{messageId:guid}/reactions")]
        public async Task<IActionResult> AddReaction(Guid conversationId, Guid messageId, [FromBody] AddMessageReactionDto request)
        {
            try { await _conversationService.AddReactionAsync(CurrentUserId, conversationId, messageId, request.Emoji); return NoContent(); }
            catch (InvalidOperationException exception) { return BadRequest(new { message = exception.Message }); }
        }

        [HttpDelete("{conversationId:guid}/messages/{messageId:guid}/reactions")]
        public async Task<IActionResult> RemoveReaction(Guid conversationId, Guid messageId, [FromQuery] string emoji)
        {
            try { await _conversationService.RemoveReactionAsync(CurrentUserId, conversationId, messageId, emoji); return NoContent(); }
            catch (InvalidOperationException exception) { return BadRequest(new { message = exception.Message }); }
        }

        [HttpPost("{conversationId:guid}/messages/{messageId:guid}/pin")]
        public async Task<IActionResult> PinMessage(Guid conversationId, Guid messageId)
        {
            try { await _conversationService.PinMessageAsync(CurrentUserId, conversationId, messageId); return NoContent(); }
            catch (InvalidOperationException exception) { return BadRequest(new { message = exception.Message }); }
        }

        [HttpDelete("{conversationId:guid}/messages/{messageId:guid}/pin")]
        public async Task<IActionResult> UnpinMessage(Guid conversationId, Guid messageId)
        {
            try { await _conversationService.UnpinMessageAsync(CurrentUserId, conversationId, messageId); return NoContent(); }
            catch (InvalidOperationException exception) { return BadRequest(new { message = exception.Message }); }
        }

        [HttpGet("{conversationId:guid}/pins")]
        public async Task<IActionResult> GetPinnedMessages(Guid conversationId)
        {
            try { return Ok(await _conversationService.GetPinnedMessagesAsync(CurrentUserId, conversationId)); }
            catch (InvalidOperationException exception) { return NotFound(new { message = exception.Message }); }
        }

    [HttpGet("{conversationId:guid}/messages")]
    public async Task<IActionResult> GetMessages(
        Guid conversationId,
        [FromQuery] int pageSize = 50,
        [FromQuery] Guid? before = null)
    {
        try
        {
            return Ok(await _conversationService.GetMessagePageAsync(
                CurrentUserId, conversationId, pageSize, before));
        }
        catch (ArgumentOutOfRangeException exception)
        {
            return BadRequest(new { message = exception.Message });
        }
        catch (InvalidOperationException exception)
        {
            return NotFound(new { message = exception.Message });
        }
    }

    [HttpPost("{conversationId:guid}/read")]
    public async Task<IActionResult> MarkRead(Guid conversationId)
    {
        try
        {
            await _conversationService.MarkReadAsync(CurrentUserId, conversationId);
            return NoContent();
        }
        catch (InvalidOperationException exception)
        {
            return NotFound(new { message = exception.Message });
        }
    }

    [HttpPost("{conversationId:guid}/files")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(ConversationFileService.MaxRequestBytes)]
    [RequestFormLimits(MultipartBodyLengthLimit = ConversationFileService.MaxRequestBytes)]
    public async Task<IActionResult> UploadFile(
        Guid conversationId,
        IFormFile file,
        CancellationToken cancellationToken)
    {
        try
        {
            var uploaded = await _fileService.UploadAsync(
                CurrentUserId, conversationId, file, cancellationToken);
            return Created(uploaded.Media?.DownloadUrl, uploaded);
        }
        catch (ConversationFileValidationException exception)
        {
            return BadRequest(new { message = exception.Message });
        }
    }

    [HttpGet("{conversationId:guid}/media")]
    public async Task<IActionResult> GetMedia(Guid conversationId, [FromQuery] string? kind)
    {
        try
        {
            return Ok(await _fileService.GetMediaAsync(CurrentUserId, conversationId, kind));
        }
        catch (InvalidOperationException exception)
        {
            return NotFound(new { message = exception.Message });
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new { message = exception.Message });
        }
    }

    [HttpGet("{conversationId:guid}/files/{fileId:guid}")]
    public async Task<IActionResult> DownloadFile(
        Guid conversationId,
        Guid fileId,
        CancellationToken cancellationToken)
    {
        var file = await _fileService.GetDownloadInfoAsync(CurrentUserId, conversationId, fileId);
        if (file is null)
            return NotFound();

        Response.ContentType = "application/octet-stream";
        Response.Headers.XContentTypeOptions = "nosniff";
        Response.ContentLength = file.Value.Size;
        Response.Headers.ContentDisposition = new ContentDispositionHeaderValue("attachment")
        {
            FileNameStar = file.Value.FileName
        }.ToString();
        await _fileService.DownloadAsync(
            CurrentUserId, conversationId, fileId, Response.Body, cancellationToken);
        return new EmptyResult();
    }
}
