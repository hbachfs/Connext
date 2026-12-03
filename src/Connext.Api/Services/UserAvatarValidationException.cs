namespace Connext.Api.Services;

public sealed class UserAvatarValidationException(string message) : InvalidOperationException(message);
