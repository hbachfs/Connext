using System.Net.Mail;
using System.Text.RegularExpressions;
using Connext.Data;
using Connext.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Connext.Shared.DTOs.Auth;

namespace Connext.Api.Services;

public class AuthService : IAuthService
{
    private static readonly Regex PhoneRx = new(@"^\+?\d{9,15}$", RegexOptions.Compiled);

    private readonly AppDbContext _context;
    private readonly IEmailService _emailSender;   // CHỈNH: đúng tên interface mail thật
    private readonly IHostEnvironment _env;
    private readonly IConfiguration _config;
    private readonly ILogger<AuthService> _logger;
    private readonly JwtHelper _jwt;


    // CHỈNH: nếu constructor cũ có tham số khác thì giữ lại và thêm vào
    public AuthService(AppDbContext context, IEmailService emailSender, IHostEnvironment env,
        IConfiguration config, ILogger<AuthService> logger, JwtHelper jwt)
    {
        _context = context;
        _emailSender = emailSender;
        _env = env;
        _config = config;
        _logger = logger;
        _jwt = jwt;
    }

    // ------------------------------------------------------------ Đăng ký
    public async Task<RegisterResult> RegisterAsync(RegisterRequestDto req)
    {
        var email = req.Email?.Trim().ToLowerInvariant() ?? "";
        var phone = req.Phone?.Trim() ?? "";          
        var name = req.FullName?.Trim() ?? "";        

        if (name.Length is 0 or > 100 || !PhoneRx.IsMatch(phone) || !MailAddress.TryCreate(email, out _))
            return new(RegisterError.Invalid, "Thông tin đăng ký không hợp lệ.");

        if (await _context.Users.AnyAsync(u => u.Email == email))
            return new(RegisterError.EmailTaken, "Email đã được đăng ký.");
        if (await _context.Users.AnyAsync(u => u.Phone == phone))
            return new(RegisterError.PhoneTaken, "Số điện thoại đã được đăng ký.");

        var password = PasswordPolicy.Generate();
        var user = new User
        {
            Id = Guid.NewGuid(),
            FullName = name,
            Email = email,
            Phone = phone,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(password)
        };
        _context.Users.Add(user);

        try { await _context.SaveChangesAsync(); }
        catch (DbUpdateException)   // hai request trùng nhau cùng lúc: unique index chặn
        {
            _context.Entry(user).State = EntityState.Detached;
            return new(RegisterError.EmailTaken, "Email hoặc số điện thoại đã được đăng ký.");
        }

        // Dự phòng demo: Development và chưa cấu hình SMTP thì chỉ ghi log
        var smtpConfigured = !string.IsNullOrWhiteSpace(_config["Email:Host"]);  // CHỈNH: khóa SMTP thật
        if (_env.IsDevelopment() && !smtpConfigured)
        {
            _logger.LogWarning("[DEV] Mật khẩu tạm của {Email}: {Password}", email, password);
            return new(RegisterError.None);
        }

        try
        {
            // CHỈNH: đúng tên hàm và tham số của IEmailService
            await _emailSender.SendEmailAsync(email, "Mật khẩu đăng nhập Connext",
                $"Xin chào {name},\n\nMật khẩu của bạn: {password}\nĐăng nhập bằng số điện thoại {phone}. Hãy đổi mật khẩu sau khi đăng nhập.");
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Gửi mail đăng ký thất bại cho {Email}", email);
            _context.Users.Remove(user);   // không giữ tài khoản mà người dùng không biết mật khẩu
            await _context.SaveChangesAsync();
            return new(RegisterError.MailFailed, "Không gửi được email. Vui lòng thử lại sau.");
        }

        return new(RegisterError.None);
    }

    // ------------------------------------------------------------ Đăng nhập (giữ nguyên bằng SĐT + mật khẩu)
    // CHỈNH: nếu file cũ đã có LoginAsync, dán lại thân hàm cũ thay cho khối dưới.
    public async Task<AuthResponseDto?> LoginAsync(LoginRequestDto req)
    {
        var user = await _context.Users.FirstOrDefaultAsync(u => u.Phone == req.PhoneNumber);
        if (user == null || !BCrypt.Net.BCrypt.Verify(req.Password, user.PasswordHash))
            return null;

        user.IsOnline = true;
        user.LastSeenAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();

        return new AuthResponseDto
        {
            UserId = user.Id,
            Token = _jwt.GenerateToken(user)   // CHỈNH: đúng tên hàm của JwtHelper
        };
    }
}