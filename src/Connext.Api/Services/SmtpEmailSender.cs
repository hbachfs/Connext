using System.Net;
using System.Net.Mail;

namespace Connext.Api.Services;

public class SmtpEmailSender : IEmailSender
{
    private readonly IConfiguration _configuration;

    public SmtpEmailSender(IConfiguration configuration)
    {
        _configuration = configuration;
    }

    public async Task SendPasswordResetCodeAsync(string email, string code)
    {
        await SendEmailAsync(
            email,
            "Mã xác minh đặt lại mật khẩu Connext",
            $"Mã xác minh của bạn là {code}. Mã có hiệu lực trong 10 phút.");
    }

    public async Task SendInitialPasswordAsync(string email, string phoneNumber, string password)
    {
        await SendEmailAsync(
            email,
            "Mật khẩu tạm thời cho tài khoản Connext",
            $"Tài khoản Connext của bạn đã được tạo.\n\n" +
            $"Số điện thoại đăng nhập: {phoneNumber}\n" +
            $"Mật khẩu tạm thời: {password}\n\n" +
            "Vui lòng đăng nhập và đổi mật khẩu ngay trong lần đầu sử dụng.");
    }

    private async Task SendEmailAsync(string email, string subject, string body)
    {
        var smtp = _configuration.GetSection("Smtp");
        var host = smtp["Host"];
        var from = smtp["From"];
        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(from))
            throw new EmailSenderNotConfiguredException("SMTP Host and From must be configured.");

        using var message = new MailMessage(from, email)
        {
            Subject = subject,
            Body = body,
            IsBodyHtml = false
        };
        using var client = new SmtpClient(host, smtp.GetValue("Port", 587))
        {
            EnableSsl = smtp.GetValue("EnableSsl", true)
        };

        var username = smtp["Username"];
        var password = smtp["Password"];
        if (!string.IsNullOrEmpty(username))
            client.Credentials = new NetworkCredential(username, password ?? string.Empty);

        await client.SendMailAsync(message);
    }
}
