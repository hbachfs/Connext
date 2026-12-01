namespace Connext.Shared.Validation;

public static class PasswordPolicy
{
    public const string ErrorMessage =
        "Mật khẩu phải có ít nhất 8 ký tự, bao gồm chữ hoa, chữ thường, chữ số và ký tự đặc biệt.";

    public static string? GetValidationError(string? password)
    {
        if (string.IsNullOrEmpty(password) ||
            password.Length < 8 ||
            !password.Any(char.IsUpper) ||
            !password.Any(char.IsLower) ||
            !password.Any(char.IsDigit) ||
            !password.Any(character =>
                !char.IsLetterOrDigit(character) && !char.IsWhiteSpace(character)))
        {
            return ErrorMessage;
        }

        return null;
    }

    public static bool IsValid(string? password) => GetValidationError(password) is null;
}
