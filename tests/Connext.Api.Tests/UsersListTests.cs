using System.Security.Claims;
using System.Text.Json;
using Connext.Api.Controllers;
using Connext.Data;
using Connext.Data.Entities;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Xunit;

public class UsersListTests
{
    private static (UsersController ctrl, AppDbContext db, Guid me) Setup(int others)
    {
        var db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        var me = Guid.NewGuid();
        db.Users.Add(TestData.NewUser(me));
        for (var i = 0; i < others; i++)
        {
            var u = TestData.NewUser(Guid.NewGuid());
            u.FullName = $"Nguoi {i:D2}";
            db.Users.Add(u);
        }
        db.SaveChanges();

        var ctrl = new UsersController(db)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity(
                        new[] { new Claim(ClaimTypes.NameIdentifier, me.ToString()) }, "test"))
                }
            }
        };
        return (ctrl, db, me);
    }

    // Đọc property không phân biệt hoa/thường (id/Id, data/Data...) và báo rõ các tên đang có nếu thiếu
    private static JsonElement Prop(JsonElement e, string name)
    {
        foreach (var p in e.EnumerateObject())
            if (string.Equals(p.Name, name, StringComparison.OrdinalIgnoreCase))
                return p.Value;
        throw new KeyNotFoundException(
            $"Không có thuộc tính '{name}'. Hiện có: {string.Join(", ", e.EnumerateObject().Select(x => x.Name))}");
    }

    private static bool Has(JsonElement e, string name) =>
        e.EnumerateObject().Any(p => string.Equals(p.Name, name, StringComparison.OrdinalIgnoreCase));

    private static (List<JsonElement> items, int total) Read(IActionResult result)
    {
        var ok = Assert.IsType<OkObjectResult>(result);
        var root = JsonDocument.Parse(JsonSerializer.Serialize(ok.Value)).RootElement.Clone();
        var data = Prop(root, "data");
        return (Prop(data, "items").EnumerateArray().ToList(), Prop(data, "total").GetInt32());
    }

    [Fact]
    public async Task Excludes_Self_And_Returns_Only_Safe_Fields()
    {
        var (ctrl, _, me) = Setup(3);
        var (items, total) = Read(await ctrl.GetUsers());

        Assert.Equal(3, total);
        Assert.DoesNotContain(items, i => Prop(i, "id").GetGuid() == me);
        Assert.False(Has(items[0], "email"));
        Assert.False(Has(items[0], "passwordHash"));
        Assert.False(Has(items[0], "phone"));   // bỏ dòng này nếu API cố ý trả số điện thoại
    }

    [Fact]
    public async Task Paginates()
    {
        var (ctrl, _, _) = Setup(25);
        var p1 = Read(await ctrl.GetUsers(page: 1, pageSize: 10));
        var p3 = Read(await ctrl.GetUsers(page: 3, pageSize: 10));

        Assert.Equal(10, p1.items.Count);
        Assert.Equal(5, p3.items.Count);
        Assert.Equal(25, p1.total);
    }

    [Fact]
    public async Task PageSize_Is_Clamped_To_100()
    {
        var (ctrl, _, _) = Setup(120);
        Assert.Equal(100, Read(await ctrl.GetUsers(pageSize: 1000)).items.Count);
    }

    [Fact]
    public async Task Search_Filters_By_Name()
    {
        var (ctrl, _, _) = Setup(15);
        var (items, total) = Read(await ctrl.GetUsers(search: "Nguoi 07"));

        Assert.Equal(1, total);
        Assert.Equal("Nguoi 07", Prop(items[0], "fullName").GetString());
    }

    [Fact]
    public async Task Blocked_Users_Are_Hidden_Both_Directions()
    {
        var (ctrl, db, me) = Setup(3);
        var users = await db.Users.Where(u => u.Id != me).OrderBy(u => u.FullName).ToListAsync();
        db.UserBlocks.Add(new UserBlock { BlockerId = me, BlockedUserId = users[0].Id });   // mình chặn
        db.UserBlocks.Add(new UserBlock { BlockerId = users[1].Id, BlockedUserId = me });   // bị chặn
        await db.SaveChangesAsync();

        var (items, total) = Read(await ctrl.GetUsers());

        Assert.Equal(1, total);
        Assert.Equal(users[2].Id, Prop(items[0], "id").GetGuid());
    }
}