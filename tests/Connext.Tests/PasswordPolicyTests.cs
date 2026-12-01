using Connext.Shared.Validation;

namespace Connext.Tests;

public class PasswordPolicyTests
{
    [Fact]
    public void IsValid_RequiresMinimumLengthAndAllCharacterGroups()
    {
        Assert.True(PasswordPolicy.IsValid("StrongPass1!"));
        Assert.False(PasswordPolicy.IsValid("Short1!"));
        Assert.False(PasswordPolicy.IsValid("lowercase1!"));
        Assert.False(PasswordPolicy.IsValid("UPPERCASE1!"));
        Assert.False(PasswordPolicy.IsValid("NoDigits!!"));
        Assert.False(PasswordPolicy.IsValid("NoSpecial1 "));
    }
}
