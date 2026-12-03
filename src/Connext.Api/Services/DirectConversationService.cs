using Connext.Data;
using Connext.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Connext.Api.Services;

public enum DirectError { None, UserNotFound, Blocked, InvalidTarget }

public record DirectResult(Conversation? Conversation, bool Created, DirectError Error)
{
    public bool Ok => Error == DirectError.None;
}

public interface IDirectConversationService
{
    Task<(Conversation Conversation, bool Created)> EnsureAsync(Guid userA, Guid userB, CancellationToken ct = default);
    Task<DirectResult> GetOrCreateAsync(Guid userId, Guid otherUserId, CancellationToken ct = default);
}

public class DirectConversationService(AppDbContext db) : IDirectConversationService
{
    // (A,B) và (B,A) cho cùng một key
    public static string BuildKey(Guid a, Guid b) =>
        a.CompareTo(b) < 0 ? $"{a:N}_{b:N}" : $"{b:N}_{a:N}";

    public async Task<(Conversation, bool)> EnsureAsync(Guid userA, Guid userB, CancellationToken ct = default)
    {
        var key = BuildKey(userA, userB);

        var existing = await FindAsync(key, ct);
        if (existing is not null) return (existing, false);

        var conv = new Conversation
        {
            Id = Guid.NewGuid(),
            IsGroup = false,
            DirectKey = key,
            CreatedById = userA,
            Members =
            [
                new ConversationMember { UserId = userA },
                new ConversationMember { UserId = userB }
            ]
        };

        db.Conversations.Add(conv);
        try
        {
            await db.SaveChangesAsync(ct);
            return (conv, true);
        }
        catch (DbUpdateException)
        {
            // Request song song đã tạo trước (vi phạm unique DirectKey) -> bỏ bản mình, lấy bản có sẵn
            foreach (var e in db.ChangeTracker.Entries().Where(e => e.State == EntityState.Added).ToList())
                e.State = EntityState.Detached;

            var again = await FindAsync(key, ct);
            if (again is not null) return (again, false);
            throw;
        }
    }

    // Không còn yêu cầu quan hệ bạn bè (theo đề của thầy). Vẫn chặn khi một trong hai bên đã chặn bên kia.
    public async Task<DirectResult> GetOrCreateAsync(Guid userId, Guid otherUserId, CancellationToken ct = default)
    {
        if (userId == otherUserId)
            return new(null, false, DirectError.InvalidTarget);

        if (!await db.Users.AnyAsync(u => u.Id == otherUserId, ct))
            return new(null, false, DirectError.UserNotFound);

        if (await IsBlockedAsync(userId, otherUserId, ct))
            return new(null, false, DirectError.Blocked);

        var (conv, created) = await EnsureAsync(userId, otherUserId, ct);
        return new(conv, created, DirectError.None);
    }

    // Chặn 2 chiều: A chặn B hoặc B chặn A đều không được nhắn tin
    private Task<bool> IsBlockedAsync(Guid a, Guid b, CancellationToken ct) =>
        db.UserBlocks.AsNoTracking().AnyAsync(x =>
            (x.BlockerId == a && x.BlockedUserId == b) ||
            (x.BlockerId == b && x.BlockedUserId == a), ct);

    private Task<Conversation?> FindAsync(string key, CancellationToken ct) =>
        db.Conversations.Include(c => c.Members)
          .FirstOrDefaultAsync(c => c.DirectKey == key, ct);
}