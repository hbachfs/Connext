using System.Security.Cryptography;
using System.Text;
using Connext.Data;
using Connext.Data.Entities;
using Connext.Shared.DTOs.Conversations;
using Microsoft.EntityFrameworkCore;

namespace Connext.Api.Services;

public static class DevelopmentDataSeeder
{
    public const string DemoPassword = "Demo@123";
    private const int MessagesPerConversation = 30;
    private const string GroupName = "Connext Demo Group";
    private static readonly Guid DirectConversationId = Guid.Parse("a14eb351-f12e-4d54-b41a-39c53d201001");
    private static readonly Guid GroupConversationId = Guid.Parse("a14eb351-f12e-4d54-b41a-39c53d201002");
    private static readonly Guid ImageAssetId = Guid.Parse("a14eb351-f12e-4d54-b41a-39c53d201003");
    private static readonly Guid FileAssetId = Guid.Parse("a14eb351-f12e-4d54-b41a-39c53d201004");
    private static readonly byte[] SamplePng =
        Convert.FromBase64String("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2cAAAAASUVORK5CYII=");
    private static readonly byte[] SampleText =
        Encoding.UTF8.GetBytes("Connext demo file. Shared agenda and test notes.\n");

    private static readonly DemoAccount[] DemoAccounts =
    [
        new("An Nguyen", "+84900000101", "demo.an@example.com"),
        new("Binh Tran", "+84900000102", "demo.binh@example.com"),
        new("Chi Le", "+84900000103", "demo.chi@example.com"),
        new("Dung Pham", "+84900000104", "demo.dung@example.com"),
        new("Em Vo", "+84900000105", "demo.em@example.com"),
        new("Phuc Hoang", "+84900000106", "demo.phuc@example.com")
    ];

    public static async Task SeedAsync(
        AppDbContext context,
        IFileStorage fileStorage,
        ILogger logger,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(context);
        ArgumentNullException.ThrowIfNull(fileStorage);
        ArgumentNullException.ThrowIfNull(logger);

        var emails = DemoAccounts.Select(account => account.Email).ToArray();
        var usersByEmail = await context.Users
            .Where(user => emails.Contains(user.Email!))
            .ToDictionaryAsync(user => user.Email!, cancellationToken);
        var createdAccounts = new List<User>();
        foreach (var account in DemoAccounts)
        {
            if (usersByEmail.ContainsKey(account.Email))
                continue;

            var user = new User
            {
                Id = StableId($"user:{account.Email}"),
                PhoneNumber = account.PhoneNumber,
                Email = account.Email,
                DisplayName = account.DisplayName,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(DemoPassword),
                MustChangePassword = false,
                CreatedAt = DateTime.UtcNow
            };
            context.Users.Add(user);
            usersByEmail.Add(account.Email, user);
            createdAccounts.Add(user);
        }

        await context.SaveChangesAsync(cancellationToken);
        var users = DemoAccounts.Select(account => usersByEmail[account.Email]).ToArray();

        await EnsureFriendshipAsync(context, users[0].Id, users[1].Id, FriendshipStatus.Accepted, cancellationToken);
        await EnsureFriendshipAsync(context, users[0].Id, users[2].Id, FriendshipStatus.Accepted, cancellationToken);
        await EnsureFriendshipAsync(context, users[1].Id, users[2].Id, FriendshipStatus.Accepted, cancellationToken);
        await EnsureFriendshipAsync(context, users[3].Id, users[4].Id, FriendshipStatus.Accepted, cancellationToken);
        await EnsureFriendshipAsync(context, users[0].Id, users[5].Id, FriendshipStatus.Pending, cancellationToken);

        if (!await context.UserBlocks.AnyAsync(
                block => block.BlockerId == users[0].Id && block.BlockedUserId == users[4].Id,
                cancellationToken))
        {
            context.UserBlocks.Add(new UserBlock
            {
                BlockerId = users[0].Id,
                BlockedUserId = users[4].Id,
                CreatedAt = DateTime.UtcNow
            });
        }

        var directConversation = await context.Conversations
            .Include(conversation => conversation.Members)
            .FirstOrDefaultAsync(conversation => conversation.Id == DirectConversationId, cancellationToken);
        if (directConversation is null)
        {
            directConversation = new Conversation
            {
                Id = DirectConversationId,
                IsGroup = false,
                CreatedById = users[0].Id,
                CreatedAt = DateTime.UtcNow.AddDays(-7)
            };
            context.Conversations.Add(directConversation);
            AddMembers(directConversation, [users[0], users[1]]);
        }

        var groupConversation = await context.Conversations
            .Include(conversation => conversation.Members)
            .FirstOrDefaultAsync(conversation => conversation.Id == GroupConversationId, cancellationToken);
        if (groupConversation is null)
        {
            groupConversation = new Conversation
            {
                Id = GroupConversationId,
                Name = GroupName,
                IsGroup = true,
                CreatedById = users[0].Id,
                CreatedAt = DateTime.UtcNow.AddDays(-5)
            };
            context.Conversations.Add(groupConversation);
            AddMembers(groupConversation, [users[0], users[1], users[2], users[3]]);
        }

        await context.SaveChangesAsync(cancellationToken);
        await AddDemoMessagesAsync(context, directConversation.Id, [users[0], users[1]], cancellationToken);
        await AddDemoMessagesAsync(context, groupConversation.Id, [users[0], users[1], users[2], users[3]], cancellationToken);
        await context.SaveChangesAsync(cancellationToken);
        await EnsureSampleAssetAsync(
            context, fileStorage, ImageAssetId, groupConversation.Id, users[0].Id,
            "meeting-board.png", ".png", "image/png", MediaKind.Image, SamplePng, cancellationToken);
        await EnsureSampleAssetAsync(
            context, fileStorage, FileAssetId, groupConversation.Id, users[1].Id,
            "demo-agenda.txt", ".txt", "text/plain", MediaKind.File, SampleText, cancellationToken);

        foreach (var user in createdAccounts)
            logger.LogInformation(
                "Development demo account created: {PhoneNumber} ({Email}), password: {DemoPassword}",
                user.PhoneNumber,
                user.Email,
                DemoPassword);
        logger.LogInformation(
            "Development demo data is ready: {UserCount} users and two conversations.",
            users.Length);
    }

    private static async Task EnsureFriendshipAsync(
        AppDbContext context,
        Guid requesterId,
        Guid addresseeId,
        FriendshipStatus status,
        CancellationToken cancellationToken)
    {
        var firstIsLow = string.CompareOrdinal(requesterId.ToString("N"), addresseeId.ToString("N")) < 0;
        var lowId = firstIsLow ? requesterId : addresseeId;
        var highId = firstIsLow ? addresseeId : requesterId;
        var friendship = await context.Friendships.FirstOrDefaultAsync(
            candidate => candidate.PairUserLowId == lowId && candidate.PairUserHighId == highId,
            cancellationToken);
        if (friendship is not null)
            return;

        context.Friendships.Add(new Friendship
        {
            Id = StableId($"friendship:{lowId:N}:{highId:N}"),
            RequesterId = requesterId,
            AddresseeId = addresseeId,
            PairUserLowId = lowId,
            PairUserHighId = highId,
            Status = status,
            CreatedAt = DateTime.UtcNow.AddDays(-3),
            UpdatedAt = DateTime.UtcNow.AddDays(-3)
        });
        await context.SaveChangesAsync(cancellationToken);
    }

    private static void AddMembers(Conversation conversation, IReadOnlyList<User> users)
    {
        conversation.Members = users.Select((user, index) => new ConversationMember
        {
            ConversationId = conversation.Id,
            UserId = user.Id,
            JoinedAt = conversation.CreatedAt,
            Role = index == 0 ? ConversationMemberRole.Admin : ConversationMemberRole.Member
        }).ToList();
    }

    private static async Task AddDemoMessagesAsync(
        AppDbContext context,
        Guid conversationId,
        IReadOnlyList<User> participants,
        CancellationToken cancellationToken)
    {
        for (var index = 0; index < MessagesPerConversation; index++)
        {
            var messageId = StableId($"message:{conversationId:N}:{index:D2}");
            if (await context.Messages.AnyAsync(message => message.Id == messageId, cancellationToken))
                continue;

            context.Messages.Add(new Message
            {
                Id = messageId,
                ConversationId = conversationId,
                SenderId = participants[index % participants.Count].Id,
                Content = $"Demo message {index + 1:D2}: trao đổi thử nghiệm cho hội thoại Connext.",
                Type = MessageType.Text,
                CreatedAt = DateTime.UtcNow.AddDays(-2).AddMinutes(index * 3)
            });
        }
    }

    private static async Task EnsureSampleAssetAsync(
        AppDbContext context,
        IFileStorage fileStorage,
        Guid assetId,
        Guid conversationId,
        Guid uploadedById,
        string fileName,
        string extension,
        string contentType,
        MediaKind kind,
        byte[] content,
        CancellationToken cancellationToken)
    {
        if (await context.MediaAssets.AnyAsync(asset => asset.Id == assetId, cancellationToken))
            return;

        var objectKey = $"{conversationId:N}/{assetId:N}{extension}";
        await using var stream = new MemoryStream(content, writable: false);
        await fileStorage.UploadAsync(objectKey, stream, content.Length, contentType, cancellationToken);
        context.MediaAssets.Add(new MediaAsset
        {
            Id = assetId,
            ConversationId = conversationId,
            UploadedById = uploadedById,
            ObjectKey = objectKey,
            FileName = fileName,
            Extension = extension,
            ContentType = contentType,
            Kind = kind,
            Size = content.Length,
            CreatedAt = DateTime.UtcNow.AddDays(-1)
        });
        await context.SaveChangesAsync(cancellationToken);
    }

    private static Guid StableId(string value)
    {
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(value));
        return new Guid(hash.AsSpan(0, 16));
    }

    private sealed record DemoAccount(string DisplayName, string PhoneNumber, string Email);
}
