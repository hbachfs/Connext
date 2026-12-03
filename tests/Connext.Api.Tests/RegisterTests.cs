using Connext.Api.Services;
using Connext.Data;
using Connext.Shared.DTOs.Auth;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

public class RegisterTests
{
    private sealed class FakeEmail : IEmailService
    {
        public bool Fail { get; set; }
        public List<(string To, string Body)> Sent { get; } = new();

        public Task SendEmailAsync(string toEmail, string subject, string body)
        {
            if (Fail) throw new InvalidOperationException("smtp down");
            Sent.Add((toEmail, body));
            return Task.CompletedTask;
        }
    }

    private sealed class FakeEnv(string name) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = name;
        public string ApplicationName { get; set; } = "Connext.Tests";
        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
        public Microsoft.Extensions.FileProviders.IFileProvider ContentRootFileProvider { get; set; } = null!;
    }

    // Production để luôn đi qua đường gửi mail (Development + chưa có SMTP chỉ ghi log)
    private static (AuthService svc, AppDbContext db, FakeEmail mail) Setup()
    {
        var db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        var mail = new FakeEmail();
        var config = new ConfigurationBuilder().Build();

        // JwtHelper không dùng khi đăng ký; CHỈNH nếu constructor của JwtHelper cần tham số khác
        var jwt = new JwtHelper(new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Jwt:Key"] = "test-key-test-key-test-key-test-key-1234",
                ["Jwt:Issuer"] = "t",
                ["Jwt:Audience"] = "t"
            }).Build(), TimeProvider.System);

        var svc = new AuthService(db, mail, new FakeEnv("Production"), config,
            NullLogger<AuthService>.Instance, jwt);
        return (svc, db, mail);
    }

    private static RegisterRequestDto Req(string email = "a@x.com", string phone = "0901234567") =>
        new() { Email = email, Phone = phone, FullName = "An" };

    [Fact]
    public async Task Register_Creates_User_Sends_Mail_With_Valid_Password()
    {
        var (svc, db, mail) = Setup();
        Assert.True((await svc.RegisterAsync(Req())).Ok);

        var user = await db.Users.SingleAsync();
        var pw = mail.Sent.Single().Body.Split("Mật khẩu của bạn: ")[1].Split('\n')[0];
        Assert.True(PasswordPolicy.IsValid(pw));
        Assert.True(BCrypt.Net.BCrypt.Verify(pw, user.PasswordHash));
        Assert.NotEqual(pw, user.PasswordHash);
    }

    [Fact]
    public async Task Duplicate_Email_And_Phone_Rejected()
    {
        var (svc, _, _) = Setup();
        await svc.RegisterAsync(Req());
        Assert.Equal(RegisterError.EmailTaken, (await svc.RegisterAsync(Req(phone: "0907654321"))).Error);
        Assert.Equal(RegisterError.PhoneTaken, (await svc.RegisterAsync(Req(email: "b@x.com"))).Error);
    }

    [Fact]
    public async Task Mail_Failure_Creates_No_Account()
    {
        var (svc, db, mail) = Setup();
        mail.Fail = true;
        Assert.Equal(RegisterError.MailFailed, (await svc.RegisterAsync(Req())).Error);
        Assert.Equal(0, await db.Users.CountAsync());
        mail.Fail = false;
        Assert.True((await svc.RegisterAsync(Req())).Ok);
    }

    [Theory]
    [InlineData("", "0901234567")]
    [InlineData("không-phải-email", "0901234567")]
    [InlineData("a@x.com", "abc")]
    public async Task Invalid_Input_Rejected(string email, string phone) =>
        Assert.Equal(RegisterError.Invalid, (await Setup().svc.RegisterAsync(Req(email, phone))).Error);

    [Fact]
    public void Generated_Passwords_Follow_Policy_And_Differ()
    {
        var set = new HashSet<string>();
        for (var i = 0; i < 200; i++)
        {
            var p = PasswordPolicy.Generate();
            Assert.True(PasswordPolicy.IsValid(p));
            Assert.True(p.Length >= 8);
            set.Add(p);
        }
        Assert.Equal(200, set.Count);
    }
}