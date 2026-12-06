using Connext.Data;
using Connext.Data.Entities;
using Connext.Shared;
using Connext.Shared.DTOs.Users;
using Microsoft.EntityFrameworkCore;

namespace Connext.Api.Services;

public class UserDirectoryService : IUserDirectoryService
{
    private const int MaxPageSize = 100;
    private readonly AppDbContext _context;

    public UserDirectoryService(AppDbContext context)
    {
        _context = context ?? throw new ArgumentNullException(nameof(context));
    }

    public async Task<UserDirectoryPageDto> GetUsersAsync(
        Guid currentUserId,
        int page,
        int pageSize,
        string? search)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(page, 1);
        ArgumentOutOfRangeException.ThrowIfLessThan(pageSize, 1);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(pageSize, MaxPageSize);

        var users = _context.Users
            .AsNoTracking()
            .Where(user => user.Id != currentUserId)
            .Where(user => !user.PhoneNumber.StartsWith("del")); // tài khoản đã xóa
        var normalizedSearch = search?.Trim();
        if (!string.IsNullOrEmpty(normalizedSearch))
        {
            var normalizedPhone = PhoneNumberNormalizer.TryNormalize(normalizedSearch, out var phoneNumber)
                ? phoneNumber
                : null;
            users = users.Where(user =>
                user.DisplayName.Contains(normalizedSearch) ||
                (normalizedPhone != null && user.PhoneNumber == normalizedPhone));
        }

        var totalCount = await users.CountAsync();
        var offset = (long)(page - 1) * pageSize;
        var items = await users
            .OrderBy(user => user.DisplayName)
            .ThenBy(user => user.Id)
            .Skip(offset > int.MaxValue ? int.MaxValue : (int)offset)
            .Take(pageSize)
            .Select(user => new UserDirectoryItemDto
            {
                Id = user.Id,
                DisplayName = user.DisplayName,
                AvatarUrl = user.AvatarUrl,
                IsOnline = user.IsOnline &&
                    (!_context.UserPrivacySettings.Any(setting => setting.UserId == user.Id) ||
                     _context.UserPrivacySettings.Any(setting =>
                         setting.UserId == user.Id &&
                         (setting.OnlineVisibility == "Everyone" ||
                          setting.OnlineVisibility == "Friends" &&
                          _context.Friendships.Any(friendship =>
                              friendship.Status == FriendshipStatus.Accepted &&
                              (friendship.RequesterId == currentUserId && friendship.AddresseeId == user.Id ||
                               friendship.RequesterId == user.Id && friendship.AddresseeId == currentUserId)) &&
                          !_context.UserBlocks.Any(block =>
                              block.BlockerId == currentUserId && block.BlockedUserId == user.Id ||
                              block.BlockerId == user.Id && block.BlockedUserId == currentUserId))))
            })
            .ToListAsync();

        return new UserDirectoryPageDto
        {
            Items = items,
            Page = page,
            PageSize = pageSize,
            TotalCount = totalCount
        };
    }
}
