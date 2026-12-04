namespace Connext.Api.Services;

public sealed class EmailSenderNotConfiguredException : InvalidOperationException
{
    public EmailSenderNotConfiguredException(string message) : base(message)
    {
    }
}

public sealed class RegistrationEmailDeliveryException : Exception
{
    public RegistrationEmailDeliveryException(string message, Exception innerException)
        : base(message, innerException)
    {
    }
}
