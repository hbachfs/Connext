using System.ComponentModel.DataAnnotations;

namespace Connext.Shared.Validation;

[AttributeUsage(AttributeTargets.Property | AttributeTargets.Field | AttributeTargets.Parameter)]
public sealed class StrongPasswordAttribute : ValidationAttribute
{
    protected override ValidationResult? IsValid(object? value, ValidationContext context)
    {
        var result = PasswordValidator.Validate(value as string);
        return result.IsValid
            ? ValidationResult.Success
            : new ValidationResult(result.Message, new[] { context.MemberName! });
    }
}