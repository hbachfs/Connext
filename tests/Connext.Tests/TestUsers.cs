using Connext.Data.Entities;

namespace Connext.Tests;

internal static class TestUsers
{
    public static User Create(string phone = "0901234567", string? name = null, string? email = null) => new()
    {
        Id = Guid.NewGuid(),
        FullName = name ?? "Test User",
        Phone = phone,
        Email = email ?? $"{phone}@test.local",
        PasswordHash = "test-hash"
    };
}