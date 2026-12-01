namespace Connext.Api.Services;

public interface IEmailSender
{
    Task SendPasswordResetCodeAsync(string email, string code);
    Task SendInitialPasswordAsync(string email, string phoneNumber, string password);
}
