using Connext.Shared.Validation;
using Xunit;

namespace Connext.Tests;

public class PasswordGeneratorTests
{
    [Fact]
    public void Generated_Passwords_Always_Satisfy_Policy()
    {
        for (var i = 0; i < 500; i++)
        {
            var pwd = PasswordGenerator.Generate();
            var result = PasswordValidator.Validate(pwd);
            Assert.True(result.IsValid, $"'{pwd}' không đạt: {result.Message}");
        }
    }

    [Theory]
    [InlineData(4)]
    [InlineData(8)]
    [InlineData(20)]
    public void Length_Is_At_Least_Minimum(int requested)
    {
        var pwd = PasswordGenerator.Generate(requested);
        Assert.Equal(Math.Max(requested, PasswordValidator.MinLength), pwd.Length);
    }

    [Fact]
    public void Generated_Passwords_Are_Different()
    {
        var set = Enumerable.Range(0, 100).Select(_ => PasswordGenerator.Generate()).ToHashSet();
        Assert.Equal(100, set.Count);
    }
}