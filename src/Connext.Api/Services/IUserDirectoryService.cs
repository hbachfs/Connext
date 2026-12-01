using Connext.Shared.DTOs.Users;

namespace Connext.Api.Services;

public interface IUserDirectoryService
{
    Task<UserDirectoryPageDto> GetUsersAsync(
        Guid currentUserId,
        int page,
        int pageSize,
        string? search);
}
