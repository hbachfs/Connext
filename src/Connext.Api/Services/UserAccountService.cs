using System.IdentityModel.Tokens.Jwt;
using Connext.Api.Hubs;
using Connext.Data;
using Connext.Data.Entities;
using Connext.Shared.DTOs.Auth;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace Connext.Api.Services;

// Các API tài khoản bổ sung cho FE (trước đây FE còn TODO): thiết bị đăng nhập, quyền riêng tư, xóa tài khoản.
public interface IUserAccountService
{
    Task RegisterSessionFromTokenAsync(Guid userId, string token, string? userAgent, string? ipAddress);
    Task<bool> TouchSessionAsync(Guid sessionId);
    Task<List<UserSessionDto>> GetSessionsAsync(Guid userId, Guid? currentSessionId);
    Task<bool> RevokeSessionAsync(Guid userId, Guid sessionId);
    Task<PrivacySettingsDto> GetPrivacyAsync(Guid userId);
    Task<PrivacySettingsDto> UpdatePrivacyAsync(Guid userId, PrivacySettingsDto settings);
    Task<bool> DeleteAccountAsync(Guid userId, string currentPassword);
}

public class UserAccountService : IUserAccountService
{
    // Claim trong JWT chứa Id phiên đăng nhập (đặt tên riêng để không bị đổi tên khi đọc token)
    public const string SessionClaimType = "cnx_sid";
    public const string DeletedDisplayName = "Người dùng đã xóa";
    private static readonly TimeSpan TouchInterval = TimeSpan.FromMinutes(1);

    private readonly AppDbContext _context;
    private readonly IHubContext<ChatHub> _hubContext;
    private readonly IConnectionTracker _connectionTracker;

    public UserAccountService(
        AppDbContext context,
        IHubContext<ChatHub> hubContext,
        IConnectionTracker connectionTracker)
    {
        _context = context;
        _hubContext = hubContext;
        _connectionTracker = connectionTracker;
    }

    // Gọi ngay sau khi đăng nhập thành công: lưu phiên với Id lấy từ claim cnx_sid của token
    public async Task RegisterSessionFromTokenAsync(Guid userId, string token, string? userAgent, string? ipAddress)
    {
        var sid = new JwtSecurityTokenHandler().ReadJwtToken(token).Claims
            .FirstOrDefault(claim => claim.Type == SessionClaimType)?.Value;
        if (!Guid.TryParse(sid, out var sessionId) ||
            await _context.UserSessions.AnyAsync(session => session.Id == sessionId))
            return;

        _context.UserSessions.Add(new UserSession
        {
            Id = sessionId,
            UserId = userId,
            DeviceName = DescribeDevice(userAgent),
            IpAddress = ipAddress?.Length > 64 ? ipAddress[..64] : ipAddress,
            CreatedAt = DateTime.UtcNow,
            LastActiveAt = DateTime.UtcNow
        });
        await _context.SaveChangesAsync();
    }

    // Kiểm tra mỗi request: phiên đã bị thu hồi thì từ chối token; cập nhật lần hoạt động gần nhất
    public async Task<bool> TouchSessionAsync(Guid sessionId)
    {
        var session = await _context.UserSessions.FirstOrDefaultAsync(item => item.Id == sessionId);
        if (session is null)
            return true; // token cấp trước khi có tính năng này: vẫn cho dùng
        if (session.RevokedAt is not null)
            return false;
        if (DateTime.UtcNow - session.LastActiveAt > TouchInterval)
        {
            session.LastActiveAt = DateTime.UtcNow;
            await _context.SaveChangesAsync();
        }
        return true;
    }

    public async Task<List<UserSessionDto>> GetSessionsAsync(Guid userId, Guid? currentSessionId)
    {
        var sessions = await _context.UserSessions
            .Where(session => session.UserId == userId && session.RevokedAt == null)
            .OrderByDescending(session => session.LastActiveAt)
            .ToListAsync();
        return sessions.Select(session => new UserSessionDto
        {
            Id = session.Id,
            DeviceName = session.DeviceName,
            IpAddress = session.IpAddress,
            CreatedAt = session.CreatedAt,
            LastActiveAt = session.LastActiveAt,
            Current = session.Id == currentSessionId
        }).ToList();
    }

    public async Task<bool> RevokeSessionAsync(Guid userId, Guid sessionId)
    {
        var session = await _context.UserSessions.FirstOrDefaultAsync(item =>
            item.Id == sessionId && item.UserId == userId && item.RevokedAt == null);
        if (session is null)
            return false;
        session.RevokedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();
        return true;
    }

    public async Task<PrivacySettingsDto> GetPrivacyAsync(Guid userId)
    {
        var setting = await _context.UserPrivacySettings.FirstOrDefaultAsync(item => item.UserId == userId);
        return ToDto(setting ?? new UserPrivacySetting { UserId = userId });
    }

    public async Task<PrivacySettingsDto> UpdatePrivacyAsync(Guid userId, PrivacySettingsDto settings)
    {
        var setting = await _context.UserPrivacySettings.FirstOrDefaultAsync(item => item.UserId == userId);
        var previousVisibility = setting?.OnlineVisibility ?? "Everyone";
        if (setting is null)
        {
            setting = new UserPrivacySetting { UserId = userId };
            _context.UserPrivacySettings.Add(setting);
        }
        setting.OnlineVisibility = settings.OnlineVisibility;
        setting.WhoCanMessage = settings.WhoCanMessage;
        setting.WhoCanCall = settings.WhoCanCall;
        setting.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();

        if (previousVisibility != setting.OnlineVisibility &&
            _connectionTracker.GetConnections(userId).Count > 0)
        {
            var oldRank = GetVisibilityRank(previousVisibility);
            var newRank = GetVisibilityRank(setting.OnlineVisibility);
            if (newRank < oldRank)
                await PublishPresenceAsync(userId, previousVisibility, false);
            if (newRank > 0)
                await PublishPresenceAsync(userId, setting.OnlineVisibility, true);
        }

        return ToDto(setting);
    }

    private async Task PublishPresenceAsync(Guid userId, string visibility, bool isOnline)
    {
        if (visibility == "Everyone")
        {
            await _hubContext.Clients.AllExcept(_connectionTracker.GetConnections(userId))
                .SendAsync("OnlineChanged", userId, isOnline);
            return;
        }

        if (visibility != "Friends")
            return;

        var friendIds = await _context.Friendships
            .Where(friendship => friendship.Status == FriendshipStatus.Accepted &&
                (friendship.RequesterId == userId || friendship.AddresseeId == userId))
            .Select(friendship => friendship.RequesterId == userId
                ? friendship.AddresseeId
                : friendship.RequesterId)
            .Where(friendId => !_context.UserBlocks.Any(block =>
                block.BlockerId == userId && block.BlockedUserId == friendId ||
                block.BlockerId == friendId && block.BlockedUserId == userId))
            .ToListAsync();

        foreach (var friendId in friendIds)
            await _hubContext.Clients.Group(ChatHub.UserRoom(friendId))
                .SendAsync("OnlineChanged", userId, isOnline);
    }

    private static int GetVisibilityRank(string visibility) => visibility switch
    {
        "Friends" => 1,
        "Everyone" => 2,
        _ => 0
    };

    // Xóa tài khoản: xác nhận mật khẩu, ẩn danh thông tin, bỏ mọi quan hệ và đăng xuất mọi thiết bị.
    // Tin nhắn cũ vẫn giữ trong hội thoại nhưng hiện tên "Người dùng đã xóa".
    public async Task<bool> DeleteAccountAsync(Guid userId, string currentPassword)
    {
        var user = await _context.Users.FirstOrDefaultAsync(item => item.Id == userId);
        if (user is null || string.IsNullOrEmpty(currentPassword) ||
            !BCrypt.Net.BCrypt.Verify(currentPassword, user.PasswordHash))
            return false;

        user.DisplayName = DeletedDisplayName;
        user.PhoneNumber = $"del{userId:N}"[..19];
        user.Email = null;
        user.AvatarUrl = null;
        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(Guid.NewGuid().ToString("N"));
        user.MustChangePassword = false;
        user.IsOnline = false;
        user.LastSeen = DateTime.UtcNow;

        _context.Friendships.RemoveRange(_context.Friendships.Where(item =>
            item.RequesterId == userId || item.AddresseeId == userId));
        _context.UserBlocks.RemoveRange(_context.UserBlocks.Where(item =>
            item.BlockerId == userId || item.BlockedUserId == userId));
        _context.UserPrivacySettings.RemoveRange(_context.UserPrivacySettings.Where(item => item.UserId == userId));
        await _context.UserSessions
            .Where(item => item.UserId == userId && item.RevokedAt == null)
            .ExecuteUpdateAsync(setters => setters.SetProperty(item => item.RevokedAt, DateTime.UtcNow));
        await _context.SaveChangesAsync();
        return true;
    }

    private static PrivacySettingsDto ToDto(UserPrivacySetting setting) => new()
    {
        OnlineVisibility = setting.OnlineVisibility,
        WhoCanMessage = setting.WhoCanMessage,
        WhoCanCall = setting.WhoCanCall
    };

    // Tên thiết bị dễ đọc từ User-Agent, ví dụ "Chrome · Windows"
    private static string DescribeDevice(string? userAgent)
    {
        if (string.IsNullOrWhiteSpace(userAgent))
            return "Thiết bị không rõ";
        var ua = userAgent;
        var browser = ua.Contains("Edg/") ? "Edge"
            : ua.Contains("CocCoc") || ua.Contains("coc_coc") ? "Cốc Cốc"
            : ua.Contains("OPR/") ? "Opera"
            : ua.Contains("Firefox/") ? "Firefox"
            : ua.Contains("Chrome/") ? "Chrome"
            : ua.Contains("Safari/") ? "Safari"
            : "Trình duyệt";
        var os = ua.Contains("Windows") ? "Windows"
            : ua.Contains("Android") ? "Android"
            : ua.Contains("iPhone") || ua.Contains("iPad") ? "iOS"
            : ua.Contains("Mac OS") ? "macOS"
            : ua.Contains("Linux") ? "Linux"
            : "Hệ điều hành khác";
        return $"{browser} · {os}";
    }
}
