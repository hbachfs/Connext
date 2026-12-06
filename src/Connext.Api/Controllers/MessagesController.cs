using System.Security.Claims;
using Connext.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Connext.Api.Controllers;

// API bổ sung cho FE (trước đây FE còn TODO): tìm tin nhắn trên mọi hội thoại
[Authorize]
[ApiController]
[Route("api/[controller]")]
public class MessagesController : ControllerBase
{
    private readonly IMessageExtrasService _extras;

    public MessagesController(IMessageExtrasService extras)
    {
        _extras = extras;
    }

    private Guid CurrentUserId => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpGet("search")]
    public async Task<IActionResult> Search([FromQuery] string query) =>
        Ok(await _extras.SearchAllAsync(CurrentUserId, query));
}
