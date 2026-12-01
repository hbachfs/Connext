using Connext.Api.Services;
using Connext.Data;
using Connext.Data.Entities;
using Connext.Shared.DTOs.Auth;
using Connext.Shared;
using Connext.Shared.Validation;
using Microsoft.Extensions.FileProviders;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using System.Net.Mail;
using Xunit;

namespace Connext.Tests;

public class AuthServiceTests
{
    private static AppDbContext CreateInMemoryDbContext()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(databaseName: Guid.NewGuid().ToString())
            .Options;

        return new AppDbContext(options);
    }

    private static IJwtTokenService CreateJwtTokenService()
    {
        var inMemorySettings = new Dictionary<string, string?>
        {
            {"JwtSettings:SecretKey", "SuperSecretKeyForTestingJwtToken1234567890!"},
            {"JwtSettings:Issuer", "ConnextApi"},
            {"JwtSettings:Audience", "ConnextWeb"},
            {"JwtSettings:ExpiryMinutes", "60"}
        };

        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(inMemorySettings)
            .Build();

        return new JwtTokenService(config);
    }

    private static AuthService CreateAuthService(
        AppDbContext context,
        TestEmailSender? emailSender = null,
        string environmentName = "Production",
        ILogger<AuthService>? logger = null) =>
        new(
            context,
            CreateJwtTokenService(),
            emailSender ?? new TestEmailSender(),
            new TestHostEnvironment { EnvironmentName = environmentName },
            logger ?? NullLogger<AuthService>.Instance);

    [Fact]
    public async Task RegisterAsync_ValidRequest_CreatesUserAndEmailsGeneratedPassword()
    {
        using var context = CreateInMemoryDbContext();
        var sender = new TestEmailSender();
        var authService = CreateAuthService(context, sender);

        var request = new RegisterRequestDto
        {
            PhoneNumber = "0987654321",
            Email = " Test@Example.com ",
            DisplayName = "Test User"
        };

        var response = await authService.RegisterAsync(request);

        Assert.True(response.InitialPasswordSentByEmail);
        Assert.Contains("được gửi qua email", response.Message);
        Assert.Equal(PhoneNumberNormalizer.Normalize(request.PhoneNumber), response.PhoneNumber);
        Assert.Equal("test@example.com", sender.Email);
        Assert.Equal(PhoneNumberNormalizer.Normalize(request.PhoneNumber), sender.PhoneNumber);
        Assert.NotNull(sender.Password);
        Assert.True(PasswordPolicy.IsValid(sender.Password));

        var savedUser = await context.Users.FirstOrDefaultAsync(u =>
            u.PhoneNumber == PhoneNumberNormalizer.Normalize(request.PhoneNumber));
        Assert.NotNull(savedUser);
        Assert.Equal(request.DisplayName, savedUser.DisplayName);
        Assert.True(savedUser.MustChangePassword);
        Assert.Equal("test@example.com", savedUser.Email);
        Assert.True(BCrypt.Net.BCrypt.Verify(sender.Password, savedUser.PasswordHash));
    }

    [Fact]
    public async Task RegisterAsync_RejectsRegistrationWhenPasswordEmailCannotBeSent()
    {
        using var context = CreateInMemoryDbContext();
        var sender = new TestEmailSender
        {
            InitialPasswordException = new SmtpException("SMTP unavailable")
        };
        var authService = CreateAuthService(context, sender);

        var exception = await Assert.ThrowsAsync<RegistrationEmailDeliveryException>(() =>
            authService.RegisterAsync(new RegisterRequestDto
            {
                PhoneNumber = "0987654321",
                Email = "test@example.com",
                DisplayName = "Test User"
            }));

        Assert.Contains("Vui lòng thử lại", exception.Message);
        Assert.Empty(await context.Users.ToListAsync());
    }

    [Fact]
    public async Task RegisterAsync_RejectsRegistrationWhenSmtpIsNotConfiguredOutsideDevelopment()
    {
        using var context = CreateInMemoryDbContext();
        var sender = new TestEmailSender
        {
            InitialPasswordException = new EmailSenderNotConfiguredException("SMTP not configured")
        };
        var authService = CreateAuthService(context, sender);

        await Assert.ThrowsAsync<RegistrationEmailDeliveryException>(() =>
            authService.RegisterAsync(new RegisterRequestDto
            {
                PhoneNumber = "0987654321",
                Email = "test@example.com",
                DisplayName = "Test User"
            }));

        Assert.Empty(await context.Users.ToListAsync());
    }

    [Fact]
    public async Task RegisterAsync_DevelopmentWithoutSmtpLogsPasswordAndCreatesAccount()
    {
        using var context = CreateInMemoryDbContext();
        var sender = new TestEmailSender
        {
            InitialPasswordException = new EmailSenderNotConfiguredException("SMTP not configured")
        };
        var logger = new CapturingLogger<AuthService>();
        var authService = CreateAuthService(context, sender, Environments.Development, logger);

        var result = await authService.RegisterAsync(new RegisterRequestDto
        {
            PhoneNumber = "0987654321",
            Email = "test@example.com",
            DisplayName = "Test User"
        });

        Assert.False(result.InitialPasswordSentByEmail);
        Assert.Contains("log Development", result.Message);
        Assert.NotNull(sender.Password);
        Assert.Contains(logger.Messages, message => message.Contains(sender.Password));
        Assert.Single(await context.Users.ToListAsync());
    }

    [Fact]
    public async Task RegisterAsync_DuplicatePhoneNumber_ThrowsInvalidOperationException()
    {
        using var context = CreateInMemoryDbContext();
        var sender = new TestEmailSender();
        var authService = CreateAuthService(context, sender);

        var existingUser = new User
        {
            Id = Guid.NewGuid(),
            PhoneNumber = PhoneNumberNormalizer.Normalize("0987654321"),
            DisplayName = "Existing User",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("Password123!")
        };
        context.Users.Add(existingUser);
        await context.SaveChangesAsync();

        var duplicateRequest = new RegisterRequestDto
        {
            PhoneNumber = "0987654321",
            Email = "another@example.com",
            DisplayName = "Duplicate User"
        };

        var ex = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            authService.RegisterAsync(duplicateRequest));

        Assert.Equal("Số điện thoại đã được đăng ký.", ex.Message);
        Assert.Null(sender.Password);
    }

    [Fact]
    public async Task RegisterAsync_RejectsDuplicateEmail()
    {
        using var context = CreateInMemoryDbContext();
        var existingUser = new User
        {
            Id = Guid.NewGuid(),
            PhoneNumber = PhoneNumberNormalizer.Normalize("0987654321"),
            Email = "person@example.com",
            DisplayName = "Existing User",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("Password123!")
        };
        context.Users.Add(existingUser);
        await context.SaveChangesAsync();
        var sender = new TestEmailSender();
        var authService = CreateAuthService(context, sender);

        var exception = await Assert.ThrowsAsync<InvalidOperationException>(() =>
            authService.RegisterAsync(new RegisterRequestDto
            {
                PhoneNumber = "0912345678",
                Email = "PERSON@example.com",
                DisplayName = "Duplicate User"
            }));

        Assert.Equal("Email đã được đăng ký.", exception.Message);
        Assert.Null(sender.Password);
    }

    [Fact]
    public async Task LoginAsync_ValidCredentials_ReturnsAuthResponseWithoutMarkingUserOnline()
    {
        // Arrange
        using var context = CreateInMemoryDbContext();
        var authService = CreateAuthService(context);

        var plainPassword = "MySecretPassword123!";
        var user = new User
        {
            Id = Guid.NewGuid(),
            PhoneNumber = PhoneNumberNormalizer.Normalize("0912345678"),
            DisplayName = "Nguyen Van B",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(plainPassword),
            IsOnline = false,
            MustChangePassword = true
        };
        context.Users.Add(user);
        await context.SaveChangesAsync();

        var loginRequest = new LoginRequestDto
        {
            PhoneNumber = "0912345678",
            Password = plainPassword
        };

        // Act
        var response = await authService.LoginAsync(loginRequest);

        // Assert
        Assert.NotNull(response);
        Assert.NotEmpty(response.Token);
        Assert.Equal(user.Id, response.UserId);
        Assert.Equal(user.PhoneNumber, response.PhoneNumber);
        Assert.True(response.MustChangePassword);

        var updatedUser = await context.Users.FindAsync(user.Id);
        Assert.NotNull(updatedUser);
        Assert.False(updatedUser.IsOnline);
        Assert.Null(updatedUser.LastSeen);
    }

    [Fact]
    public async Task LoginAsync_WrongPassword_ReturnsNull()
    {
        // Arrange
        using var context = CreateInMemoryDbContext();
        var authService = CreateAuthService(context);

        var user = new User
        {
            Id = Guid.NewGuid(),
            PhoneNumber = PhoneNumberNormalizer.Normalize("0912345678"),
            DisplayName = "Nguyen Van B",
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("CorrectPassword123!"),
            IsOnline = false
        };
        context.Users.Add(user);
        await context.SaveChangesAsync();

        var loginRequest = new LoginRequestDto
        {
            PhoneNumber = "0912345678",
            Password = "WrongPassword999!"
        };

        // Act
        var response = await authService.LoginAsync(loginRequest);

        // Assert
        Assert.Null(response);
    }

    [Fact]
    public async Task LoginAsync_UserNotFound_ReturnsNull()
    {
        // Arrange
        using var context = CreateInMemoryDbContext();
        var authService = CreateAuthService(context);

        var loginRequest = new LoginRequestDto
        {
            PhoneNumber = "0999999999",
            Password = "SomePassword123!"
        };

        // Act
        var response = await authService.LoginAsync(loginRequest);

        // Assert
        Assert.Null(response);
    }

    [Fact]
    public async Task LogoutAsync_SetsUserOfflineAndUpdatesLastSeen()
    {
        using var context = CreateInMemoryDbContext();
        var user = new User
        {
            Id = Guid.NewGuid(),
            PhoneNumber = "+84901234567",
            DisplayName = "Online",
            PasswordHash = "test-hash",
            IsOnline = true
        };
        context.Users.Add(user);
        await context.SaveChangesAsync();

        await CreateAuthService(context).LogoutAsync(user.Id);

        Assert.False(user.IsOnline);
        Assert.NotNull(user.LastSeen);
    }

    private sealed class TestEmailSender : IEmailSender
    {
        public string? Email { get; private set; }
        public string? PhoneNumber { get; private set; }
        public string? Password { get; private set; }
        public Exception? InitialPasswordException { get; init; }

        public Task SendPasswordResetCodeAsync(string email, string code) => Task.CompletedTask;

        public Task SendInitialPasswordAsync(string email, string phoneNumber, string password)
        {
            Email = email;
            PhoneNumber = phoneNumber;
            Password = password;
            return InitialPasswordException is null
                ? Task.CompletedTask
                : Task.FromException(InitialPasswordException);
        }
    }

    private sealed class TestHostEnvironment : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = Environments.Production;
        public string ApplicationName { get; set; } = "Connext.Tests";
        public string ContentRootPath { get; set; } = Directory.GetCurrentDirectory();
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    private sealed class CapturingLogger<T> : ILogger<T>
    {
        public List<string> Messages { get; } = [];

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel,
            EventId eventId,
            TState state,
            Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            Messages.Add(formatter(state, exception));
        }
    }
}
