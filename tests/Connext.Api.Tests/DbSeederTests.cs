
using Connext.Api.Data;
using Connext.Data;
using Microsoft.EntityFrameworkCore;
using Xunit;

public class DbSeederTests
{
    private static async Task<(AppDbContext db, string webRoot)> RunAsync(int times)
    {
        var db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        var webRoot = Path.Combine(Path.GetTempPath(), "seed-" + Guid.NewGuid().ToString("N"));
        for (var i = 0; i < times; i++) await DbSeeder.SeedAsync(db, webRoot, pw => "hash:" + pw);
        return (db, webRoot);
    }

    [Fact]
    public async Task Seed_Creates_Expected_Data()
    {
        var (db, webRoot) = await RunAsync(1);

        Assert.Equal(6, await db.Users.CountAsync());
        Assert.Equal(5, await db.Friendships.CountAsync());
        Assert.Equal(1, await db.UserBlocks.CountAsync());
        Assert.Equal(2, await db.Conversations.CountAsync());
        Assert.True(await db.Messages.CountAsync(m => m.ConversationId == DbSeeder.DirectConvId) > 20);   // đủ 3 trang với pageSize 10
        Assert.True(await db.Messages.AnyAsync(m => m.Type == "image"));
        Assert.True(await db.Messages.AnyAsync(m => m.Type == "file"));
        Assert.Equal(3, await db.ConversationMembers.CountAsync(m => m.ConversationId == DbSeeder.GroupConvId));
        Assert.True(File.Exists(Path.Combine(webRoot, "uploads", "demo-anh.png")));
    }

    [Fact]
    public async Task Seed_Twice_Does_Not_Duplicate()
    {
        var (once, _) = await RunAsync(1);
        var (twice, _) = await RunAsync(2);

        Assert.Equal(await once.Users.CountAsync(), await twice.Users.CountAsync());
        Assert.Equal(await once.Friendships.CountAsync(), await twice.Friendships.CountAsync());
        Assert.Equal(await once.Conversations.CountAsync(), await twice.Conversations.CountAsync());
        Assert.Equal(await once.Messages.CountAsync(), await twice.Messages.CountAsync());
        Assert.Equal(await once.ConversationMembers.CountAsync(), await twice.ConversationMembers.CountAsync());
    }

    [Fact]
    public async Task All_Users_Share_The_Demo_Password_Hash()
    {
        var (db, _) = await RunAsync(1);
        Assert.All(await db.Users.ToListAsync(), u => Assert.Equal("hash:Demo@123", u.PasswordHash));
    }
}