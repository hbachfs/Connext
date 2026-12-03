using System.Security.Cryptography;

namespace Connext.Api.Services;

public static class PasswordPolicy
{
	public const int MinLength = 8;
	private const string Lower = "abcdefghijkmnopqrstuvwxyz";      // bỏ l để dễ đọc
	private const string Upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";        // bỏ I, O
	private const string Digits = "23456789";                        // bỏ 0, 1
	private const string Special = "!@#$%^&*?-_";
	private const string All = Lower + Upper + Digits + Special;

	public static bool IsValid(string? p) =>
		p is { Length: >= MinLength } &&
		p.Any(char.IsLower) && p.Any(char.IsUpper) && p.Any(char.IsDigit) &&
		p.Any(c => !char.IsLetterOrDigit(c));

	// Luôn có đủ 4 nhóm ký tự, rồi xáo trộn để vị trí không đoán được
	public static string Generate(int length = 12)
	{
		if (length < MinLength) length = MinLength;
		var chars = new List<char>
		{
			Pick(Lower), Pick(Upper), Pick(Digits), Pick(Special)
		};
		while (chars.Count < length) chars.Add(Pick(All));

		for (var i = chars.Count - 1; i > 0; i--)   // Fisher-Yates
		{
			var j = RandomNumberGenerator.GetInt32(i + 1);
			(chars[i], chars[j]) = (chars[j], chars[i]);
		}
		return new string(chars.ToArray());
	}

	private static char Pick(string set) => set[RandomNumberGenerator.GetInt32(set.Length)];
}