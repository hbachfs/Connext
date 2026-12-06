using Connext.Api.Hubs;
using Connext.Data;
using Connext.Data.Entities;
using Connext.Shared.DTOs.Conversations;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace Connext.Api.Services;

// Các API tin nhắn bổ sung cho FE (trước đây FE còn TODO): sửa tin, xóa phía mình, tìm kiếm, thành viên nhóm.
public interface IMessageExtrasService
{
    Task<MessageResponseDto> EditMessageAsync(Guid userId, Guid conversationId, Guid messageId, string content);
    Task HideMessageAsync(Guid userId, Guid conversationId, Guid messageId);
    Task<List<MessageResponseDto>> SearchInConversationAsync(Guid userId, Guid conversationId, string query);
    Task<List<GlobalMessageSearchResultDto>> SearchAllAsync(Guid userId, string query);
    Task<List<ConversationMemberDto>> GetMembersAsync(Guid userId, Guid conversationId);
}

public class MessageExtrasService : IMessageExtrasService
{
    private const int MaxSearchResults = 50;
    private readonly AppDbContext _context;
    private readonly IHubContext<ChatHub> _hubContext;

    public MessageExtrasService(AppDbContext context, IHubContext<ChatHub> hubContext)
    {
        _context = context;
        _hubContext = hubContext;
    }

    private Task<bool> IsMemberAsync(Guid userId, Guid conversationId) =>
        _context.ConversationMembers.AnyAsync(member =>
            member.UserId == userId && member.ConversationId == conversationId);

    private async Task EnsureMemberAsync(Guid userId, Guid conversationId)
    {
        if (!await IsMemberAsync(userId, conversationId))
            throw new InvalidOperationException("Bạn không thuộc cuộc hội thoại này.");
    }

    private IQueryable<Message> MessagesWithDetails() => _context.Messages
        .Include(message => message.Sender)
        .Include(message => message.Receipts)
        .Include(message => message.Reactions)
        .Include(message => message.Mentions)
        .Include(message => message.Poll).ThenInclude(poll => poll!.Options)
        .Include(message => message.Poll).ThenInclude(poll => poll!.Votes)
        .Include(message => message.MediaAsset)
        .Include(message => message.ReplyToMessage).ThenInclude(reply => reply!.Sender);

    private Task<List<ConversationService.ConversationMemberReadState>> ReadStatesAsync(Guid conversationId) =>
        _context.ConversationMembers
            .Where(member => member.ConversationId == conversationId)
            .Select(member => new ConversationService.ConversationMemberReadState(
                member.UserId, member.JoinedAt, member.LastReadAt))
            .ToListAsync();

    // Người gửi sửa nội dung tin chữ; báo realtime "MessageEdited" cho cả hội thoại
    public async Task<MessageResponseDto> EditMessageAsync(
        Guid userId, Guid conversationId, Guid messageId, string content)
    {
        await EnsureMemberAsync(userId, conversationId);
        content = content?.Trim() ?? string.Empty;
        if (content.Length is < 1 or > 2000)
            throw new InvalidOperationException("Nội dung tin nhắn phải từ 1 đến 2000 ký tự.");

        var message = await _context.Messages.FirstOrDefaultAsync(item =>
            item.Id == messageId && item.ConversationId == conversationId);
        if (message is null)
            throw new InvalidOperationException("Tin nhắn không tồn tại.");
        if (message.SenderId != userId)
            throw new InvalidOperationException("Chỉ người gửi mới sửa được tin nhắn.");
        if (message.IsDeleted)
            throw new InvalidOperationException("Không thể sửa tin nhắn đã thu hồi.");
        if (message.Type != MessageType.Text)
            throw new InvalidOperationException("Chỉ sửa được tin nhắn chữ.");

        message.Content = content;
        message.EditedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();

        var saved = await MessagesWithDetails().FirstAsync(item => item.Id == messageId);
        var response = ConversationService.ToResponse(saved, userId, await ReadStatesAsync(conversationId));
        await _hubContext.Clients.Group(ChatHub.ConversationRoom(conversationId))
            .SendAsync("MessageEdited", response);
        return response;
    }

    // Ẩn tin chỉ ở phía người dùng này; người khác vẫn thấy
    public async Task HideMessageAsync(Guid userId, Guid conversationId, Guid messageId)
    {
        await EnsureMemberAsync(userId, conversationId);
        var exists = await _context.Messages.AnyAsync(item =>
            item.Id == messageId && item.ConversationId == conversationId);
        if (!exists)
            throw new InvalidOperationException("Tin nhắn không tồn tại.");
        if (await _context.MessageHides.AnyAsync(hide => hide.UserId == userId && hide.MessageId == messageId))
            return;

        _context.MessageHides.Add(new MessageHide { UserId = userId, MessageId = messageId });
        await _context.SaveChangesAsync();
    }

    private IQueryable<Message> SearchableMessages(Guid userId, string query) => _context.Messages
        .Where(message => !message.IsDeleted &&
                          message.Type == MessageType.Text &&
                          message.Content.Contains(query) &&
                          !_context.MessageHides.Any(hide =>
                              hide.UserId == userId && hide.MessageId == message.Id));

    // Tìm tin chữ trong một hội thoại (mới nhất trước)
    public async Task<List<MessageResponseDto>> SearchInConversationAsync(
        Guid userId, Guid conversationId, string query)
    {
        await EnsureMemberAsync(userId, conversationId);
        query = query?.Trim() ?? string.Empty;
        if (query.Length < 1)
            return [];

        var ids = await SearchableMessages(userId, query)
            .Where(message => message.ConversationId == conversationId)
            .OrderByDescending(message => message.CreatedAt)
            .Select(message => message.Id)
            .Take(MaxSearchResults)
            .ToListAsync();
        var messages = await MessagesWithDetails()
            .Where(message => ids.Contains(message.Id))
            .OrderByDescending(message => message.CreatedAt)
            .ToListAsync();
        var readStates = await ReadStatesAsync(conversationId);
        return messages.Select(message => ConversationService.ToResponse(message, userId, readStates)).ToList();
    }

    // Tìm tin chữ trên mọi hội thoại người dùng đang tham gia
    public async Task<List<GlobalMessageSearchResultDto>> SearchAllAsync(Guid userId, string query)
    {
        query = query?.Trim() ?? string.Empty;
        if (query.Length < 2)
            return [];

        var conversationIds = _context.ConversationMembers
            .Where(member => member.UserId == userId)
            .Select(member => member.ConversationId);

        return await SearchableMessages(userId, query)
            .Where(message => conversationIds.Contains(message.ConversationId))
            .OrderByDescending(message => message.CreatedAt)
            .Take(MaxSearchResults)
            .Select(message => new GlobalMessageSearchResultDto
            {
                ConversationId = message.ConversationId,
                IsGroup = message.Conversation.IsGroup,
                ConversationName = message.Conversation.IsGroup
                    ? message.Conversation.Name!
                    : message.Conversation.Members
                        .Where(other => other.UserId != userId)
                        .Select(other => other.User.DisplayName)
                        .FirstOrDefault()!,
                MessageId = message.Id,
                SenderId = message.SenderId,
                SenderDisplayName = message.Sender.DisplayName,
                Content = message.Content,
                CreatedAt = message.CreatedAt
            })
            .ToListAsync();
    }

    // Danh sách thành viên hội thoại (quản trị viên trước)
    public async Task<List<ConversationMemberDto>> GetMembersAsync(Guid userId, Guid conversationId)
    {
        await EnsureMemberAsync(userId, conversationId);
        return await _context.ConversationMembers
            .Where(member => member.ConversationId == conversationId)
            .OrderByDescending(member => member.UserId == member.Conversation.CreatedById)
            .ThenByDescending(member => member.Role)
            .ThenBy(member => member.JoinedAt)
            .Select(member => new ConversationMemberDto
            {
                UserId = member.UserId,
                DisplayName = member.User.DisplayName,
                AvatarUrl = member.User.AvatarUrl,
                Role = member.Role == ConversationMemberRole.Admin ? "Admin" : "Member",
                IsOwner = member.UserId == member.Conversation.CreatedById,
                IsOnline = member.User.IsOnline &&
                    (!_context.UserPrivacySettings.Any(setting => setting.UserId == member.UserId) ||
                     _context.UserPrivacySettings.Any(setting =>
                         setting.UserId == member.UserId &&
                         (setting.OnlineVisibility == "Everyone" ||
                          setting.OnlineVisibility == "Friends" &&
                          _context.Friendships.Any(friendship =>
                              friendship.Status == FriendshipStatus.Accepted &&
                              (friendship.RequesterId == userId && friendship.AddresseeId == member.UserId ||
                               friendship.RequesterId == member.UserId && friendship.AddresseeId == userId)) &&
                          !_context.UserBlocks.Any(block =>
                              block.BlockerId == userId && block.BlockedUserId == member.UserId ||
                              block.BlockerId == member.UserId && block.BlockedUserId == userId)))),
                JoinedAt = member.JoinedAt
            })
            .ToListAsync();
    }
}
