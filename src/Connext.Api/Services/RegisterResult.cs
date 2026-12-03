namespace Connext.Api.Services;

public enum RegisterError { None, Invalid, EmailTaken, PhoneTaken, MailFailed }

public record RegisterResult(RegisterError Error, string? Message = null)
{
    public bool Ok => Error == RegisterError.None;
}