using System.Net.Mail;
using System.Security.Cryptography;
using Connext.Data;
using Connext.Data.Entities;
using Connext.Shared;
using Connext.Shared.DTOs.Auth;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Hosting;

namespace Connext.Api.Services;

public class AuthService : IAuthService
{
    private const int InitialPasswordLength = 16;
    private const string UppercaseCharacters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    private const string LowercaseCharacters = "abcdefghijkmnopqrstuvwxyz";
    private const string DigitCharacters = "23456789";
    private const string SpecialCharacters = "!@#$%^&*()-_=+[]{}?";
    private const string AllPasswordCharacters =
        UppercaseCharacters + LowercaseCharacters + DigitCharacters + SpecialCharacters;

    private readonly AppDbContext _dbContext;
    private readonly IJwtTokenService _jwtTokenService;
    private readonly IEmailSender _emailSender;
    private readonly IHostEnvironment _environment;
    private readonly ILogger<AuthService> _logger;

    public AuthService(
        AppDbContext dbContext,
        IJwtTokenService jwtTokenService,
        IEmailSender emailSender,
        IHostEnvironment environment,
        ILogger<AuthService> logger)
    {
        _dbContext = dbContext ?? throw new ArgumentNullException(nameof(dbContext));
        _jwtTokenService = jwtTokenService ?? throw new ArgumentNullException(nameof(jwtTokenService));
        _emailSender = emailSender ?? throw new ArgumentNullException(nameof(emailSender));
        _environment = environment ?? throw new ArgumentNullException(nameof(environment));
        _logger = logger ?? throw new ArgumentNullException(nameof(logger));
    }

    public async Task<RegisterResponseDto> RegisterAsync(RegisterRequestDto request)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (!PhoneNumberNormalizer.TryNormalize(request.PhoneNumber, out var phoneNumber))
            throw new InvalidOperationException("Số điện thoại không hợp lệ.");
        var email = NormalizeEmail(request.Email);
        if (email is null)
            throw new InvalidOperationException("Email là bắt buộc.");

        var existingUser = await _dbContext.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(user => user.PhoneNumber == phoneNumber ||
                user.Email == email);

        if (existingUser is not null)
            throw new InvalidOperationException(existingUser.PhoneNumber == phoneNumber
                ? "Số điện thoại đã được đăng ký."
                : "Email đã được đăng ký.");

        var initialPassword = GenerateInitialPassword();
        var initialPasswordSentByEmail = true;
        try
        {
            await _emailSender.SendInitialPasswordAsync(email, phoneNumber, initialPassword);
        }
        catch (EmailSenderNotConfiguredException exception) when (_environment.IsDevelopment())
        {
            initialPasswordSentByEmail = false;
            _logger.LogWarning(
                exception,
                "SMTP is not configured in Development. Initial password for {PhoneNumber}: {InitialPassword}",
                phoneNumber,
                initialPassword);
        }
        catch (EmailSenderNotConfiguredException exception)
        {
            _logger.LogError(exception, "SMTP is not configured; registration email could not be sent.");
            throw new RegistrationEmailDeliveryException(
                "Email chưa được cấu hình. Vui lòng thử lại sau.",
                exception);
        }
        catch (SmtpException exception)
        {
            _logger.LogError(exception, "Initial password email could not be delivered to {Email}.", email);
            throw new RegistrationEmailDeliveryException(
                "Không thể gửi mật khẩu tạm qua email. Vui lòng thử lại.",
                exception);
        }
        catch (InvalidOperationException exception)
        {
            _logger.LogError(exception, "Initial password email could not be sent to {Email}.", email);
            throw new RegistrationEmailDeliveryException(
                "Không thể gửi mật khẩu tạm qua email. Vui lòng thử lại.",
                exception);
        }

        var user = new User
        {
            Id = Guid.NewGuid(),
            PhoneNumber = phoneNumber,
            Email = email,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(initialPassword),
            DisplayName = request.DisplayName,
            CreatedAt = DateTime.UtcNow,
            MustChangePassword = true
        };

        _dbContext.Users.Add(user);
        try
        {
            await _dbContext.SaveChangesAsync();
        }
        catch (DbUpdateException exception) when (IsUniqueConstraintViolation(exception))
        {
            _dbContext.Entry(user).State = EntityState.Detached;
            throw new InvalidOperationException("Số điện thoại hoặc email đã được đăng ký.", exception);
        }

        return new RegisterResponseDto
        {
            PhoneNumber = user.PhoneNumber,
            InitialPasswordSentByEmail = initialPasswordSentByEmail,
            Message = initialPasswordSentByEmail
                ? "Tài khoản đã được tạo. Mật khẩu tạm đã được gửi qua email."
                : "Tài khoản đã được tạo. Mật khẩu tạm được ghi trong log Development."
        };
    }

    public async Task<AuthResponseDto?> LoginAsync(LoginRequestDto request)
    {
        ArgumentNullException.ThrowIfNull(request);

        if (!PhoneNumberNormalizer.TryNormalize(request.PhoneNumber, out var phoneNumber))
            return null;

        var user = await _dbContext.Users
            .FirstOrDefaultAsync(u => u.PhoneNumber == phoneNumber);

        if (user is null)
        {
            return null; // Không tìm thấy user
        }

        if (!BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash))
        {
            return null; // Sai mật khẩu
        }

        var token = _jwtTokenService.GenerateToken(user);

        return new AuthResponseDto
        {
            Token = token,
            UserId = user.Id,
            PhoneNumber = user.PhoneNumber,
            DisplayName = user.DisplayName,
            AvatarUrl = user.AvatarUrl,
            MustChangePassword = user.MustChangePassword
        };
    }

    public async Task LogoutAsync(Guid userId)
    {
        var user = await _dbContext.Users.FindAsync(userId);
        if (user is null)
            return;

        user.IsOnline = false;
        user.LastSeen = DateTime.UtcNow;
        await _dbContext.SaveChangesAsync();
    }

    private static string? NormalizeEmail(string? email) =>
        string.IsNullOrWhiteSpace(email) ? null : email.Trim().ToLowerInvariant();

    private static string GenerateInitialPassword()
    {
        var password = new char[InitialPasswordLength];
        password[0] = PickRandomCharacter(UppercaseCharacters);
        password[1] = PickRandomCharacter(LowercaseCharacters);
        password[2] = PickRandomCharacter(DigitCharacters);
        password[3] = PickRandomCharacter(SpecialCharacters);

        for (var index = 4; index < password.Length; index++)
            password[index] = PickRandomCharacter(AllPasswordCharacters);

        for (var index = password.Length - 1; index > 0; index--)
        {
            var otherIndex = RandomNumberGenerator.GetInt32(index + 1);
            (password[index], password[otherIndex]) = (password[otherIndex], password[index]);
        }

        return new string(password);
    }

    private static char PickRandomCharacter(string characters) =>
        characters[RandomNumberGenerator.GetInt32(characters.Length)];

    private static bool IsUniqueConstraintViolation(DbUpdateException exception) =>
        exception.GetBaseException() is SqlException { Number: 2601 or 2627 };
}
