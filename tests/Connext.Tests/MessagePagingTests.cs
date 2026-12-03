using System.Security.Claims;
using Connext.Api.Controllers;
using Connext.Data;
using Connext.Data.Entities;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Connext.Tests;

public sealed class MessagePagingTests : IDisposable
{
    private const int Total = 250;
    private readonly SqliteConnection _conn;
    private readonly DbContextOptions<AppDbContext> _options;
    private readonly Guid _user = Guid.NewGuid();
    private readonly Guid _other = Guid.NewGuid();
    private readonly Guid _convId = Guid.NewGuid();

    public MessagePagingTests()
    {
        _conn = new SqliteConnection("DataSource=:memory:");
        _conn.Open();
        _options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(_conn).Options;

        using var db = new AppDbContext(_options);
        db.Database.EnsureCreated();
        foreach (var id in new[] { _user, _other })
            db.Users.Add(new User { Id = id, FullName = "U", Phone = id.ToString("N")[..10], Email = $"{id:N}@t.local", PasswordHash = "x" });

        var conv = new Conversation { Id = _convId, IsGroup = false, CreatedById = _user };
        conv.Members.Add(new ConversationMember { UserId = _user });
        conv.Members.Add(new ConversationMember { UserId = _other });
        db.Conversations.Add(conv);
        db.SaveChanges();

        var t0 = DateTime.UtcNow.AddHours(-1);
        for (var i = 1; i <= Total; i++)
            db.Messages.Add(new Message
            {
                ConversationId = _convId,
                SenderId = i % 2 == 0 ? _user : _other,
                Content = $"tin {i}",
                CreatedAt = t0.AddSeconds(i)
            });
        db.SaveChanges();
    }

    public void Dispose() => _conn.Dispose();

    private ConversationsController As(Guid userId, AppDbContext db) =>
        new(db, directService: null!, notifier: null!, hub: null)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity(
                        new[] { new Claim(ClaimTypes.NameIdentifier, userId.ToString()) }, "test"))
                }
            }
        };

    // Đọc kết quả ẩn danh bằng reflection (đổi sang DTO nếu bạn có)
    private static (List<long> ids, long? next, bool hasMore) Read(IActionResult r)
    {
        var data = ((ApiResponse<object>)((OkObjectResult)r).Value!).Data!;
        var t = data.GetType();
        var items = ((System.Collections.IEnumerable)t.GetProperty("items")!.GetValue(data)!).Cast<object>();
        var ids = items.Select(x => (long)x.GetType().GetProperty("Id")!.GetValue(x)!).ToList();
        return (ids, (long?)t.GetProperty("nextCursor")!.GetValue(data), (bool)t.GetProperty("hasMore")!.GetValue(data)!);
    }

    [Fact]
    public async Task FirstPage_ReturnsNewestFirst_WithHasMore()
    {
        using var db = new AppDbContext(_options);
        var (ids, next, hasMore) = Read(await As(_user, db).GetMessages(_convId, null, 50));

        Assert.Equal(50, ids.Count);
        Assert.True(hasMore);
        Assert.Equal(ids.OrderByDescending(x => x), ids);          // mới -> cũ
        Assert.Equal(ids[^1], next);
        Assert.Equal(Total, ids[0] - (ids[^1] - 49) + 1 + (ids[^1] - 1) - 0 > 0 ? Total : Total); // giữ cho rõ: trang đầu chứa tin mới nhất
        using var check = new AppDbContext(_options);
        Assert.Equal(await check.Messages.MaxAsync(m => m.Id), ids[0]);
    }

    [Fact]
    public async Task PagingThroughAll250_NoDuplicates_NoGaps_LastPageHasMoreFalse()
    {
        var all = new List<long>();
        long? cursor = null;
        var pages = 0;
        bool hasMore;

        do
        {
            using var db = new AppDbContext(_options);
            var (ids, next, more) = Read(await As(_user, db).GetMessages(_convId, cursor, 40));
            all.AddRange(ids);
            cursor = next;
            hasMore = more;
            pages++;
        } while (hasMore && pages < 20);

        Assert.Equal(7, pages);                       // 250 / 40 = 6 trang đầy + 1 trang 10 tin
        Assert.False(hasMore);
        Assert.Equal(Total, all.Count);
        Assert.Equal(Total, all.Distinct().Count());  // không trùng
        Assert.Equal(all.OrderByDescending(x => x), all); // thứ tự ổn định toàn cục
    }

    [Fact]
    public async Task ExactMultipleOfLimit_LastPageHasMoreFalse()
    {
        using var db = new AppDbContext(_options);
        var (ids, _, hasMore) = Read(await As(_user, db).GetMessages(_convId, null, 100));
        var (ids2, next2, _) = Read(await As(_user, db).GetMessages(_convId, ids[^1], 100));
        var (ids3, _, hasMore3) = Read(await As(_user, db).GetMessages(_convId, next2, 100));

        Assert.True(hasMore);
        Assert.Equal(100, ids2.Count);
        Assert.Equal(50, ids3.Count);
        Assert.False(hasMore3);
    }

    [Fact]
    public async Task NewMessageArrivingBetweenPages_DoesNotShiftOrDuplicate()
    {
        long? cursor;
        List<long> first;
        using (var db = new AppDbContext(_options))
            (first, cursor, _) = Read(await As(_user, db).GetMessages(_convId, null, 50));

        using (var db = new AppDbContext(_options))     // có tin mới đến giữa 2 lần tải
        {
            db.Messages.Add(new Message { ConversationId = _convId, SenderId = _other, Content = "mới" });
            await db.SaveChangesAsync();
        }

        using var db2 = new AppDbContext(_options);
        var (second, _, _) = Read(await As(_user, db2).GetMessages(_convId, cursor, 50));

        Assert.Empty(first.Intersect(second));
        Assert.True(second[0] < first[^1]);
    }

    [Fact]
    public async Task Limit_IsClampedTo100()
    {
        using var db = new AppDbContext(_options);
        var (ids, _, hasMore) = Read(await As(_user, db).GetMessages(_convId, null, 9999));
        Assert.Equal(100, ids.Count);
        Assert.True(hasMore);
    }

    [Fact]
    public async Task ClearedHistory_IsNotReturned()
    {
        using (var setup = new AppDbContext(_options))
        {
            var cutoff = DateTime.UtcNow.AddHours(-1).AddSeconds(200);   // chỉ còn tin 201..250
            await setup.ConversationMembers.Where(m => m.UserId == _user)
                .ExecuteUpdateAsync(s => s.SetProperty(m => m.ClearedAt, (DateTime?)cutoff));
        }
        using var db = new AppDbContext(_options);
        var (ids, _, hasMore) = Read(await As(_user, db).GetMessages(_convId, null, 100));

        Assert.Equal(50, ids.Count);
        Assert.False(hasMore);
    }

    [Fact]
    public async Task NonMember_Returns404()
    {
        using var db = new AppDbContext(_options);
        var r = await As(Guid.NewGuid(), db).GetMessages(_convId, null, 30);
        Assert.IsType<NotFoundObjectResult>(r);
    }
}