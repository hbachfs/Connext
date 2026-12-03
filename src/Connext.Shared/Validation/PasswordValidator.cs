namespace Connext.Shared.Validation;

public sealed record PasswordValidationResult(bool IsValid, IReadOnlyList<string> Errors)
{
	public string Message => string.Join(" ", Errors);
}

public static class PasswordValidator
{
	public const int MinLength = 8;

	public static PasswordValidationResult Validate(string? password)
	{
		var errors = new List<string>();

		if (string.IsNullOrEmpty(password))
		{
			errors.Add("Mật khẩu không được để trống.");
			return new(false, errors);
		}

		if (password.Length < MinLength)
			errors.Add($"Mật khẩu phải có ít nhất {MinLength} ký tự.");
		if (!password.Any(char.IsLower))
			errors.Add("Mật khẩu phải có ít nhất 1 chữ thường (a-z).");
		if (!password.Any(char.IsUpper))
			errors.Add("Mật khẩu phải có ít nhất 1 chữ hoa (A-Z).");
		if (!password.Any(char.IsDigit))
			errors.Add("Mật khẩu phải có ít nhất 1 chữ số (0-9).");
		if (!password.Any(c => !char.IsLetterOrDigit(c) && !char.IsWhiteSpace(c)))
			errors.Add("Mật khẩu phải có ít nhất 1 ký tự đặc biệt (ví dụ: ! @ # $ %).");

		return new(errors.Count == 0, errors);
	}
}