using System.ComponentModel.DataAnnotations;

namespace Connext.Shared.Validation;

[AttributeUsage(AttributeTargets.Property | AttributeTargets.Field | AttributeTargets.Parameter)]
public sealed class PasswordPolicyAttribute : ValidationAttribute
{
    public PasswordPolicyAttribute() : base(PasswordPolicy.ErrorMessage)
    {
    }

    protected override ValidationResult? IsValid(object? value, ValidationContext validationContext)
    {
        var error = PasswordPolicy.GetValidationError(value as string);
        return error is null ? ValidationResult.Success : new ValidationResult(error);
    }
}
