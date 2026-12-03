using System.Security.Claims;
using Connext.Api.Controllers;
using Connext.Api.Hubs;
using Connext.Data;
using Connext.Data.Entities;
using Connext.Shared;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Connext.Tests;

public sealed class GroupOwnerRulesTests : IDisposable
{
    private readonly SqliteConnection _conn;
    private readonly DbContextOptions<AppDbContext> _options;
    private readonly FakeHub _hub = new();

    public GroupOwnerRulesTests()
    {
        _conn = new SqliteConnection("DataSource=:memory:");
        _conn.Open();
        _options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(_conn).Options;
        using var db = new AppDbContext(_options);
        db.Database.EnsureCreated();
    }

    public void Dispose() => _conn.Dispose();

    // ------------------------------------------------------------------ helpers
    private AppDbContext Db() => new(_options);

    private ConversationsController As(Guid userId, AppDbContext db) =>
        new(db, directService: null!, notifier: null!, hub: _hub)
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

    private static int Status(IActionResult r) => ((ObjectResult)r).StatusCode ?? 200;

    private static Guid NewUser(AppDbContext db)
    {
        var id = Guid.NewGuid();
        db.Users.Add(new User
        {
            Id = id,
            FullName = "User " + id.ToString("N")[..6],
            Phone = "09" + Random.Shared.NextInt64(10_000_000, 99_999_999),
            Email = $"{id:N}@test.local",
            PasswordHash = "x"
        });
        return id;
    }

    private static void Befriend(AppDbContext db, Guid a, Guid b) =>
        db.Friendships.Add(new Friendship
        {
            RequesterId = a,
            AddresseeId = b,
            Status = FriendshipStatus.Accepted,
            // Nếu 2 thuộc tính này là computed/không có setter thì xóa 2 dòng dưới
            PairUserLowId = a.CompareTo(b) < 0 ? a : b,
            PairUserHighId = a.CompareTo(b) < 0 ? b : a
        });

    private record Seed(Guid GroupId, Guid Owner, List<Guid> Others, Guid Outsider);

    // Nhóm `size` người (Owner + size-1 người khác). Outsider không ở trong nhóm,
    // là bạn của Owner và của Others[0] (để chứng minh 403 là do không phải owner, không phải do không phải bạn bè).
    private Seed SeedGroup(int size)
    {
        using var db = Db();
        var owner = NewUser(db);
        var others = Enumerable.Range(0, size - 1).Select(_ => NewUser(db)).ToList();
        var outsider = NewUser(db);

        foreach (var u in others.Append(outsider)) Befriend(db, owner, u);
        Befriend(db, others[0], outsider);

        var t0 = DateTime.UtcNow.AddDays(-1);
        var group = new Conversation { Id = Guid.NewGuid(), IsGroup = true, Name = "Nhóm test", CreatedById = owner };
        group.Members.Add(new ConversationMember { UserId = owner, Role = "Admin", JoinedAt = t0 });
        for (var i = 0; i < others.Count; i++)
            group.Members.Add(new ConversationMember { UserId = others[i], Role = "Member", JoinedAt = t0.AddMinutes(i + 1) });

        db.Conversations.Add(group);
        db.SaveChanges();
        return new Seed(group.Id, owner, others, outsider);
    }

    private IEnumerable<string> GroupsThatGot(string method) =>
        _hub.Sent.Where(s => s.Method == method).Select(s => s.Group);

    // ================================================================== 1. Thêm thành viên: chỉ owner
    [Fact]
    public async Task AddMembers_ByOwner_Succeeds_And_NotifiesNewMember()
    {
        var s = SeedGroup(3);
        using var db = Db();

        var r = await As(s.Owner, db).AddMembers(s.GroupId, new AddMembersRequest { MemberIds = new List<Guid> { s.Outsider } });

        Assert.Equal(200, Status(r));
        using var check = Db();
        Assert.Equal(4, await check.ConversationMembers.CountAsync(m => m.ConversationId == s.GroupId));
        Assert.Contains(ChatHub.UserGroup(s.Outsider), GroupsThatGot("AddedToConversation"));
    }

    [Fact]
    public async Task AddMembers_ByNonOwner_Returns403_EvenIfAdmin()
    {
        var s = SeedGroup(3);
        using (var setup = Db())   // thăng người thường thành Admin: vẫn không phải owner
        {
            await setup.ConversationMembers
                .Where(m => m.ConversationId == s.GroupId && m.UserId == s.Others[0])
                .ExecuteUpdateAsync(u => u.SetProperty(m => m.Role, "Admin"));
        }
        using var db = Db();

        var r = await As(s.Others[0], db).AddMembers(s.GroupId, new AddMembersRequest { MemberIds = new List<Guid> { s.Outsider } });

        Assert.Equal(403, Status(r));
        using var check = Db();
        Assert.Equal(3, await check.ConversationMembers.CountAsync(m => m.ConversationId == s.GroupId));
    }

    // ================================================================== 2. Xóa thành viên: chỉ owner
    [Fact]
    public async Task RemoveMember_ByOwner_Succeeds_And_NotifiesRemovedUser()
    {
        var s = SeedGroup(4);
        using var db = Db();

        var r = await As(s.Owner, db).RemoveMember(s.GroupId, s.Others[2]);

        Assert.Equal(200, Status(r));
        using var check = Db();
        Assert.False(await check.ConversationMembers.AnyAsync(m => m.ConversationId == s.GroupId && m.UserId == s.Others[2]));
        Assert.Contains(ChatHub.UserGroup(s.Others[2]), GroupsThatGot("RemovedFromConversation"));
    }

    [Fact]
    public async Task RemoveMember_ByNonOwner_Returns403_EvenIfAdmin()
    {
        var s = SeedGroup(4);
        using (var setup = Db())
        {
            await setup.ConversationMembers
                .Where(m => m.ConversationId == s.GroupId && m.UserId == s.Others[0])
                .ExecuteUpdateAsync(u => u.SetProperty(m => m.Role, "Admin"));
        }
        using var db = Db();

        var r = await As(s.Others[0], db).RemoveMember(s.GroupId, s.Others[1]);

        Assert.Equal(403, Status(r));
        using var check = Db();
        Assert.True(await check.ConversationMembers.AnyAsync(m => m.ConversationId == s.GroupId && m.UserId == s.Others[1]));
    }

    [Fact]
    public async Task RemoveMember_ThatLeavesFewerThan3_Returns400()
    {
        var s = SeedGroup(3);
        using var db = Db();

        var r = await As(s.Owner, db).RemoveMember(s.GroupId, s.Others[0]);

        Assert.Equal(400, Status(r));
        using var check = Db();
        Assert.Equal(3, await check.ConversationMembers.CountAsync(m => m.ConversationId == s.GroupId));
    }

    [Fact]
    public async Task Leave_ByOwner_TransfersOwnershipToEarliestMember()
    {
        var s = SeedGroup(4);
        using var db = Db();

        var r = await As(s.Owner, db).Leave(s.GroupId);

        Assert.Equal(200, Status(r));
        using var check = Db();
        var g = await check.Conversations.Include(c => c.Members).SingleAsync(c => c.Id == s.GroupId);
        Assert.Equal(s.Others[0], g.CreatedById);
        Assert.Equal("Admin", g.Members.Single(m => m.UserId == s.Others[0]).Role);
        Assert.DoesNotContain(g.Members, m => m.UserId == s.Owner);
    }

    [Fact]
    public async Task Leave_WhenGroupWouldDropBelow3_DisbandsGroup()
    {
        var s = SeedGroup(3);
        using var db = Db();

        var r = await As(s.Others[0], db).Leave(s.GroupId);

        Assert.Equal(200, Status(r));
        using var check = Db();
        Assert.Empty(await check.ConversationMembers.Where(m => m.ConversationId == s.GroupId).ToListAsync());
        Assert.Equal(3, GroupsThatGot("ConversationDisbanded").Count());
    }

    // ================================================================== 3. DELETE /api/conversations/{id}
    [Fact]
    public async Task DeleteGroup_ByOwner_RemovesGroupMembersAndMessages_AndNotifiesAllMembers()
    {
        var s = SeedGroup(3);
        var other = SeedGroup(3);   // nhóm khác: dữ liệu phải còn nguyên
        long firstMsgId;
        using (var setup = Db())
        {
            var m1 = new Message { ConversationId = s.GroupId, SenderId = s.Owner, Content = "xin chào" };
            setup.Messages.Add(m1);
            await setup.SaveChangesAsync();
            firstMsgId = m1.Id;

            setup.Messages.Add(new Message { ConversationId = s.GroupId, SenderId = s.Others[0], Content = "trả lời", ReplyToMessageId = m1.Id });
            setup.MessageReactions.Add(new MessageReaction { MessageId = m1.Id, UserId = s.Others[0], Emoji = "👍" });
            setup.MessageMentions.Add(new MessageMention { MessageId = m1.Id, UserId = s.Others[1] });
            setup.Messages.Add(new Message { ConversationId = other.GroupId, SenderId = other.Owner, Content = "không được xóa" });
            await setup.SaveChangesAsync();
        }
        using var db = Db();

        var r = await As(s.Owner, db).Delete(s.GroupId);

        Assert.Equal(200, Status(r));
        using var check = Db();
        Assert.False(await check.Conversations.AnyAsync(c => c.Id == s.GroupId));
        Assert.False(await check.ConversationMembers.AnyAsync(m => m.ConversationId == s.GroupId));
        Assert.False(await check.Messages.AnyAsync(m => m.ConversationId == s.GroupId));
        Assert.False(await check.MessageReactions.AnyAsync(x => x.MessageId == firstMsgId));
        Assert.False(await check.MessageMentions.AnyAsync(x => x.MessageId == firstMsgId));

        Assert.True(await check.Conversations.AnyAsync(c => c.Id == other.GroupId));
        Assert.Equal(1, await check.Messages.CountAsync(m => m.ConversationId == other.GroupId));

        var notified = GroupsThatGot("ConversationDeleted").ToHashSet();
        Assert.Equal(3, notified.Count);
        Assert.Contains(ChatHub.UserGroup(s.Owner), notified);
        foreach (var id in s.Others) Assert.Contains(ChatHub.UserGroup(id), notified);
    }

    [Fact]
    public async Task DeleteGroup_ByNonOwner_Returns403_AndKeepsEverything()
    {
        var s = SeedGroup(3);
        using (var setup = Db())
        {
            setup.Messages.Add(new Message { ConversationId = s.GroupId, SenderId = s.Owner, Content = "hi" });
            await setup.SaveChangesAsync();
        }
        using var db = Db();

        var r = await As(s.Others[0], db).Delete(s.GroupId);

        Assert.Equal(403, Status(r));
        using var check = Db();
        Assert.True(await check.Conversations.AnyAsync(c => c.Id == s.GroupId));
        Assert.Equal(3, await check.ConversationMembers.CountAsync(m => m.ConversationId == s.GroupId));
        Assert.Equal(1, await check.Messages.CountAsync(m => m.ConversationId == s.GroupId));
        Assert.Empty(GroupsThatGot("ConversationDeleted"));
    }

    [Fact]
    public async Task DeleteGroup_ByNonMember_Returns404()
    {
        var s = SeedGroup(3);
        using var db = Db();

        var r = await As(s.Outsider, db).Delete(s.GroupId);

        Assert.Equal(404, Status(r));
        using var check = Db();
        Assert.True(await check.Conversations.AnyAsync(c => c.Id == s.GroupId));
    }

    [Fact]
    public async Task DeleteDirectConversation_StillOnlyHidesForCaller()
    {
        Guid a, b, convId;
        using (var setup = Db())
        {
            a = NewUser(setup);
            b = NewUser(setup);
            var conv = new Conversation { Id = Guid.NewGuid(), IsGroup = false };
            conv.Members.Add(new ConversationMember { UserId = a });
            conv.Members.Add(new ConversationMember { UserId = b });
            setup.Conversations.Add(conv);
            await setup.SaveChangesAsync();
            convId = conv.Id;
        }
        using var db = Db();

        var r = await As(a, db).Delete(convId);

        Assert.Equal(200, Status(r));
        using var check = Db();
        Assert.True(await check.Conversations.AnyAsync(c => c.Id == convId));
        Assert.True((await check.ConversationMembers.SingleAsync(m => m.ConversationId == convId && m.UserId == a)).IsHidden);
        Assert.False((await check.ConversationMembers.SingleAsync(m => m.ConversationId == convId && m.UserId == b)).IsHidden);
        Assert.Empty(GroupsThatGot("ConversationDeleted"));
    }

    // ================================================================== 4. Tối thiểu 3 thành viên khi tạo nhóm
    [Fact]
    public async Task CreateGroup_WithOnly2MembersIncludingCreator_Returns400()
    {
        Guid creator, friend;
        using (var setup = Db())
        {
            creator = NewUser(setup);
            friend = NewUser(setup);
            Befriend(setup, creator, friend);
            await setup.SaveChangesAsync();
        }
        using var db = Db();

        var r = await As(creator, db).CreateGroup(new CreateGroupRequest { Name = "Nhóm", MemberIds = new List<Guid> { friend } });

        Assert.Equal(400, Status(r));
        using var check = Db();
        Assert.False(await check.Conversations.AnyAsync(c => c.IsGroup));
    }

    [Fact]
    public async Task CreateGroup_With3MembersIncludingCreator_Succeeds_And_CreatorIsOwner()
    {
        Guid creator, f1, f2;
        using (var setup = Db())
        {
            creator = NewUser(setup);
            f1 = NewUser(setup);
            f2 = NewUser(setup);
            Befriend(setup, creator, f1);
            Befriend(setup, creator, f2);
            await setup.SaveChangesAsync();
        }
        using var db = Db();

        var r = await As(creator, db).CreateGroup(new CreateGroupRequest { Name = "Nhóm", MemberIds = new List<Guid> { f1, f2 } });

        Assert.Equal(200, Status(r));
        using var check = Db();
        var g = await check.Conversations.Include(c => c.Members).SingleAsync(c => c.IsGroup);
        Assert.Equal(creator, g.CreatedById);
        Assert.Equal(3, g.Members.Count);
        Assert.Equal("Admin", g.Members.Single(m => m.UserId == creator).Role);
    }
    [Fact]
    public async Task AddMembers_NonFriend_Succeeds()
    {
        var s = SeedGroup(3);
        Guid stranger;
        using (var setup = Db())
        {
            stranger = NewUser(setup);   // không Befriend với ai
            await setup.SaveChangesAsync();
        }
        using var db = Db();

        var r = await As(s.Owner, db).AddMembers(s.GroupId, new AddMembersRequest { MemberIds = new List<Guid> { stranger } });

        Assert.Equal(200, Status(r));
        using var check = Db();
        Assert.True(await check.ConversationMembers.AnyAsync(m => m.ConversationId == s.GroupId && m.UserId == stranger));
    }

    [Fact]
    public async Task AddMembers_BlockedUser_Returns400()
    {
        var s = SeedGroup(3);
        Guid stranger;
        using (var setup = Db())
        {
            stranger = NewUser(setup);
            setup.UserBlocks.Add(new UserBlock { BlockerId = s.Owner, BlockedUserId = stranger });
            await setup.SaveChangesAsync();
        }
        using var db = Db();

        var r = await As(s.Owner, db).AddMembers(s.GroupId, new AddMembersRequest { MemberIds = new List<Guid> { stranger } });

        Assert.Equal(400, Status(r));
    }

    [Fact]
    public async Task CreateGroup_WithNonFriends_Succeeds()
    {
        Guid creator, u1, u2;
        using (var setup = Db())
        {
            creator = NewUser(setup);
            u1 = NewUser(setup);
            u2 = NewUser(setup);   // không có quan hệ bạn bè nào
            await setup.SaveChangesAsync();
        }
        using var db = Db();

        var r = await As(creator, db).CreateGroup(new CreateGroupRequest { Name = "Nhóm", MemberIds = new List<Guid> { u1, u2 } });

        Assert.Equal(200, Status(r));
    }

    [Fact]
    public async Task CreateGroup_WithBlockedUser_Returns400()
    {
        Guid creator, u1, u2;
        using (var setup = Db())
        {
            creator = NewUser(setup);
            u1 = NewUser(setup);
            u2 = NewUser(setup);
            setup.UserBlocks.Add(new UserBlock { BlockerId = u2, BlockedUserId = creator });
            await setup.SaveChangesAsync();
        }
        using var db = Db();

        var r = await As(creator, db).CreateGroup(new CreateGroupRequest { Name = "Nhóm", MemberIds = new List<Guid> { u1, u2 } });

        Assert.Equal(400, Status(r));
        using var check = Db();
        Assert.False(await check.Conversations.AnyAsync(c => c.IsGroup));
    }

    // ------------------------------------------------------------------ hub giả: ghi lại các lần gửi
    private sealed class FakeHub : IHubContext<ChatHub>
    {
        public List<(string Group, string Method, object?[] Args)> Sent { get; } = new();
        public IHubClients Clients => new FakeClients(Sent);
        public IGroupManager Groups => throw new NotSupportedException();
    }

    private sealed class FakeClients(List<(string Group, string Method, object?[] Args)> sent) : IHubClients
    {
        private IClientProxy To(IReadOnlyList<string> groups) => new Proxy(sent, groups);
        public IClientProxy Group(string groupName) => To(new[] { groupName });
        public IClientProxy Groups(IReadOnlyList<string> groupNames) => To(groupNames);
        public IClientProxy All => To(Array.Empty<string>());
        public IClientProxy AllExcept(IReadOnlyList<string> excludedConnectionIds) => To(Array.Empty<string>());
        public IClientProxy Client(string connectionId) => To(Array.Empty<string>());
        public IClientProxy Clients(IReadOnlyList<string> connectionIds) => To(Array.Empty<string>());
        public IClientProxy GroupExcept(string groupName, IReadOnlyList<string> excludedConnectionIds) => To(new[] { groupName });
        public IClientProxy User(string userId) => To(Array.Empty<string>());
        public IClientProxy Users(IReadOnlyList<string> userIds) => To(Array.Empty<string>());
    }

    private sealed class Proxy(List<(string Group, string Method, object?[] Args)> sent, IReadOnlyList<string> groups) : IClientProxy
    {
        public Task SendCoreAsync(string method, object?[] args, CancellationToken cancellationToken = default)
        {
            foreach (var g in groups) sent.Add((g, method, args));
            return Task.CompletedTask;
        }
    }
}