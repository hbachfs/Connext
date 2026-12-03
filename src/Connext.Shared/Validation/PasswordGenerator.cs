using System.Security.Cryptography;

namespace Connext.Shared.Validation;

public static class PasswordGenerator
{
    // Bỏ các ký tự dễ nhầm (l, I, O, 0, 1) vì mật khẩu được gửi qua email để người dùng gõ lại
    private const string Lower = "abcdefghijkmnopqrstuvwxyz";
    private const string Upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    private const string Digits = "23456789";
    private const string Special = "!@#$%^&*?";

    public static string Generate(int length = 12)
    {
        if (length < PasswordValidator.MinLength) length = PasswordValidator.MinLength;

        // Đảm bảo đủ 4 nhóm, phần còn lại lấy ngẫu nhiên từ tất cả nhóm
        var chars = new List<char> { Pick(Lower), Pick(Upper), Pick(Digits), Pick(Special) };
        var all = Lower + Upper + Digits + Special;
        while (chars.Count < length) chars.Add(Pick(all));

        // Xáo trộn (Fisher-Yates) để 4 ký tự đầu không nằm ở vị trí cố định
        for (var i = chars.Count - 1; i > 0; i--)
        {
            var j = RandomNumberGenerator.GetInt32(i + 1);
            (chars[i], chars[j]) = (chars[j], chars[i]);
        }
        return new string(chars.ToArray());
    }

    private static char Pick(string s) => s[RandomNumberGenerator.GetInt32(s.Length)];
}