using Connext.Api.Hubs;
using Connext.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using Connext.Shared;
namespace Connext.Api.Controllers;

[Authorize]
[ApiController]
[Route("api/friends")]
public class FriendsController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly IHubContext<ChatHub> _hub;

    public FriendsController(AppDbContext context, IHubContext<ChatHub> hub)
    {
        _context = context;
        _hub = hub;
    }

    private Guid GetCurrentUserId() => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpGet]
    public async Task<IActionResult> GetFriends([FromQuery] int page = 1, [FromQuery] int pageSize = 20, [FromQuery] string filter = "all", [FromQuery] string sort = "asc", [FromQuery] string? search = null)
    {
        var userId = GetCurrentUserId();
        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, 100);

        // Lấy id bạn bè bằng subquery rồi truy vấn User (tránh chiếu entity qua toán tử điều kiện, EF khó dịch sang SQL)
        var friendIds = _context.Friendships
            .Where(f => f.Status == FriendshipStatus.Accepted && (f.RequesterId == userId || f.AddresseeId == userId))
            .Select(f => f.RequesterId == userId ? f.AddresseeId : f.RequesterId);

        var query = _context.Users.AsNoTracking().Where(u => friendIds.Contains(u.Id));

        if (!string.IsNullOrEmpty(search))
            query = query.Where(u => u.FullName.Contains(search) || u.Phone.Contains(search));

        // Đếm tổng số để hiển thị badge trên frontend (trước khi lọc online)
        var total = await query.CountAsync();
        var totalOnline = await query.CountAsync(u => u.IsOnline);
        var totalRequests = await _context.Friendships.CountAsync(f => f.AddresseeId == userId && f.Status == FriendshipStatus.Pending);

        if (filter.Equals("online", StringComparison.OrdinalIgnoreCase))
            query = query.Where(u => u.IsOnline);

        query = sort.Equals("desc", StringComparison.OrdinalIgnoreCase)
            ? query.OrderByDescending(u => u.FullName)
            : query.OrderBy(u => u.FullName);

        var friends = await query.Skip((page - 1) * pageSize).Take(pageSize)
            .Select(u => new FriendDto
            {
                Id = u.Id,
                FullName = u.FullName,
                AvatarUrl = u.AvatarUrl,
                IsOnline = u.IsOnline,
                LastSeenAt = u.LastSeenAt
            }).ToListAsync();

        return Ok(ApiResponse<object>.Ok(new { items = friends, total, totalOnline, totalRequests }));
    }

    [HttpGet("requests")]
    public async Task<IActionResult> GetFriendRequests()
    {
        var userId = GetCurrentUserId();

        var requests = await _context.Friendships.AsNoTracking()
            .Where(f => f.AddresseeId == userId && f.Status == FriendshipStatus.Pending)
            .Select(f => new FriendRequestDto
            {
                Id = f.Requester.Id,
                FullName = f.Requester.FullName,
                AvatarUrl = f.Requester.AvatarUrl,
                CreatedAt = f.CreatedAt,
                MutualFriendsCount = 0 // Giữ 0 cho nhẹ, có thể viết thêm logic đếm bạn chung nếu cần thiết
            })
            .ToListAsync();

        return Ok(ApiResponse<List<FriendRequestDto>>.Ok(requests));
    }

    [HttpPost("request")]
    public async Task<IActionResult> SendRequest([FromBody] SendFriendRequestDto req)
    {
        var userId = GetCurrentUserId();
        var targetUser = await _context.Users.FirstOrDefaultAsync(u => u.Phone == req.Phone);

        if (targetUser == null) return NotFound(ApiResponse<object>.Fail("Không tìm thấy người dùng với số điện thoại này."));
        if (targetUser.Id == userId) return BadRequest(ApiResponse<object>.Fail("Bạn không thể tự kết bạn với chính mình."));

        var existing = await _context.Friendships.FirstOrDefaultAsync(f =>
            (f.RequesterId == userId && f.AddresseeId == targetUser.Id) ||
            (f.RequesterId == targetUser.Id && f.AddresseeId == userId));

        if (existing != null)
        {
            if (existing.Status == FriendshipStatus.Accepted)
                return BadRequest(ApiResponse<object>.Fail("Hai người đã là bạn bè."));
            if (existing.Status == FriendshipStatus.Pending)
                return BadRequest(ApiResponse<object>.Fail("Đã có lời mời kết bạn đang chờ xử lý."));

            // Declined: người bị từ chối phải chờ hết 24 giờ
            var now = DateTime.UtcNow;
            if (existing.RequesterId == userId)
            {
                var remaining = existing.UpdatedAt + Limits.FriendRequestCooldown - now;
                if (remaining > TimeSpan.Zero)
                    return BadRequest(ApiResponse<object>.Fail(
                        $"Bạn có thể gửi lại lời mời sau {Math.Ceiling(remaining.TotalHours)} giờ."));
            }

            existing.RequesterId = userId;          // dùng lại dòng cũ (unique index của cặp)
            existing.AddresseeId = targetUser.Id;
            existing.Status = FriendshipStatus.Pending;
            existing.CreatedAt = now;
            existing.UpdatedAt = now;
            await _context.SaveChangesAsync();
            await _hub.Clients.Group(ChatHub.UserGroup(targetUser.Id)).SendAsync("FriendRequestReceived", userId);
            return Ok(ApiResponse<object>.Ok(null, "Gửi lời mời kết bạn thành công."));
        }

        _context.Friendships.Add(new Friendship
        {
            RequesterId = userId,
            AddresseeId = targetUser.Id,
            PairUserLowId = userId.CompareTo(targetUser.Id) < 0 ? userId : targetUser.Id,
            PairUserHighId = userId.CompareTo(targetUser.Id) < 0 ? targetUser.Id : userId,
            Status = FriendshipStatus.Pending
        });
        await _context.SaveChangesAsync();

        // Báo realtime cho người nhận lời mời
        await _hub.Clients.Group(ChatHub.UserGroup(targetUser.Id)).SendAsync("FriendRequestReceived", userId);

        return Ok(ApiResponse<object>.Ok(null, "Gửi lời mời kết bạn thành công."));
    }

    [HttpPost("{friendId}/accept")]
    public async Task<IActionResult> AcceptRequest(Guid friendId)
    {
        var userId = GetCurrentUserId();

        var request = await _context.Friendships.FirstOrDefaultAsync(f =>
            f.RequesterId == friendId &&
            f.AddresseeId == userId &&
            f.Status == FriendshipStatus.Pending);

        if (request == null)
        {
            return NotFound(
                ApiResponse<object>.Fail("Không tìm thấy lời mời kết bạn."));
        }

        request.Status = FriendshipStatus.Accepted;
        await _context.SaveChangesAsync();

        var conversationId = await DirectConversations.GetOrCreateAsync(
            _context,
            userId,
            friendId);

        await _hub.Clients
            .Group(ChatHub.UserGroup(friendId))
            .SendAsync("FriendRequestAccepted", userId, conversationId);

        return Ok(
            ApiResponse<object>.Ok(
                new { conversationId },
                "Đã chấp nhận lời mời."));
    }

    [HttpPost("{friendId}/decline")]
    public async Task<IActionResult> DeclineRequest(Guid friendId)
    {
        var userId = GetCurrentUserId();
        var request = await _context.Friendships.FirstOrDefaultAsync(f =>
            f.RequesterId == friendId && f.AddresseeId == userId && f.Status == FriendshipStatus.Pending);

        if (request != null)
        {
            request.Status = FriendshipStatus.Declined;   // SỬA: giữ dòng để tính cooldown
            request.UpdatedAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();
        }
        return Ok(ApiResponse<object>.Ok(null, "Đã từ chối lời mời."));
    }

    // Hủy kết bạn: hội thoại và lịch sử giữ nguyên, nhưng ChatHub từ chối gửi tin mới giữa hai người
    [HttpDelete("{friendId}")]
    public async Task<IActionResult> Unfriend(Guid friendId)
    {
        var userId = GetCurrentUserId();
        var request = await _context.Friendships.FirstOrDefaultAsync(f =>
            (f.RequesterId == friendId && f.AddresseeId == userId) ||
            (f.RequesterId == userId && f.AddresseeId == friendId));

        if (request != null)
        {
            _context.Friendships.Remove(request);
            await _context.SaveChangesAsync();
            await _hub.Clients.Group(ChatHub.UserGroup(friendId)).SendAsync("Unfriended", userId);
        }
        return Ok(ApiResponse<object>.Ok(null, "Đã hủy kết bạn."));
    }
}

