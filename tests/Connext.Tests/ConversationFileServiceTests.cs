using Connext.Api.Services;
using Connext.Data;
using Connext.Data.Entities;
using Connext.Shared.DTOs.Conversations;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;

namespace Connext.Tests;

public class ConversationFileServiceTests
{
    [Fact]
    public async Task UploadAsync_ValidatesMembershipExtensionAndFileSignature()
    {
        using var context = CreateContext();
        var memberId = Guid.NewGuid();
        var nonMemberId = Guid.NewGuid();
        var conversationId = Guid.NewGuid();
        SeedConversation(context, memberId, conversationId);
        var storage = new TestFileStorage();
        var notifier = new TestChatNotifier();
        var service = new ConversationFileService(context, storage, notifier);
        var validPng = CreateFormFile(
            [137, 80, 78, 71, 13, 10, 26, 10, 0],
            "photo.png",
            "text/html");

        await Assert.ThrowsAnyAsync<InvalidOperationException>(() =>
            service.UploadAsync(nonMemberId, conversationId, validPng, CancellationToken.None));
        await Assert.ThrowsAnyAsync<InvalidOperationException>(() =>
            service.UploadAsync(memberId, conversationId, CreateFormFile([1, 2, 3], "photo.jpg", "image/jpeg"),
                CancellationToken.None));
        await Assert.ThrowsAnyAsync<InvalidOperationException>(() =>
            service.UploadAsync(memberId, conversationId, CreateFormFile([1, 2, 3], "attack.svg", "image/svg+xml"),
                CancellationToken.None));

        var uploaded = await service.UploadAsync(memberId, conversationId, validPng, CancellationToken.None);
        var pathTraversalUpload = await service.UploadAsync(
            memberId,
            conversationId,
            CreateFormFile(
                [137, 80, 78, 71, 13, 10, 26, 10, 0],
                "../private/photo.png",
                "image/png"),
            CancellationToken.None);

        Assert.Equal(MessageType.Image, uploaded.Type);
        Assert.Equal("Image", uploaded.Media!.Kind);
        Assert.Equal("image/png", storage.ContentType);
        Assert.Equal(2, await context.MediaAssets.CountAsync());
        Assert.Equal("photo.png", pathTraversalUpload.Media!.FileName);
        Assert.NotEqual("text/html", storage.ContentType);
        Assert.Equal(2, notifier.SentMessages.Count);
        Assert.Equal(uploaded.Id, notifier.SentMessages[0].Id);
        Assert.Equal(uploaded.Media.Id, (await context.Messages.FirstAsync()).MediaAssetId);
    }

    [Fact]
    public async Task UploadAsync_CreatesAndBroadcastsFileMessageInGroupConversation()
    {
        using var context = CreateContext();
        var sender = new User
        {
            Id = Guid.NewGuid(),
            PhoneNumber = "+84901234567",
            DisplayName = "Sender",
            PasswordHash = "test"
        };
        var firstMember = new User
        {
            Id = Guid.NewGuid(),
            PhoneNumber = "+84901234568",
            DisplayName = "First",
            PasswordHash = "test"
        };
        var secondMember = new User
        {
            Id = Guid.NewGuid(),
            PhoneNumber = "+84901234569",
            DisplayName = "Second",
            PasswordHash = "test"
        };
        var conversationId = Guid.NewGuid();
        context.Users.AddRange(sender, firstMember, secondMember);
        context.Conversations.Add(new Conversation
        {
            Id = conversationId,
            CreatedById = sender.Id,
            IsGroup = true
        });
        context.ConversationMembers.AddRange(
            new ConversationMember { ConversationId = conversationId, UserId = sender.Id },
            new ConversationMember { ConversationId = conversationId, UserId = firstMember.Id },
            new ConversationMember { ConversationId = conversationId, UserId = secondMember.Id });
        await context.SaveChangesAsync();
        var notifier = new TestChatNotifier();
        var service = new ConversationFileService(context, new TestFileStorage(), notifier);

        var response = await service.UploadAsync(
            sender.Id,
            conversationId,
            CreateFormFile(System.Text.Encoding.ASCII.GetBytes("hello"), "notes.txt", "text/plain"),
            CancellationToken.None);

        Assert.Equal(MessageType.File, response.Type);
        Assert.Equal(conversationId, response.ConversationId);
        Assert.Equal("notes.txt", response.Media!.FileName);
        Assert.Equal(5, response.Media.Size);
        Assert.StartsWith($"/api/conversations/{conversationId}/files/", response.Media.DownloadUrl);
        Assert.Same(response, Assert.Single(notifier.SentMessages));
        Assert.Equal(sender.DisplayName, response.SenderDisplayName);
        Assert.Equal(sender.Id, (await context.Messages.SingleAsync()).SenderId);
    }

    [Fact]
    public async Task MediaGallery_ReturnsOnlyLinksAndRequiresMembership()
    {
        using var context = CreateContext();
        var memberId = Guid.NewGuid();
        var nonMemberId = Guid.NewGuid();
        var conversationId = Guid.NewGuid();
        SeedConversation(context, memberId, conversationId);
        context.Messages.Add(new Message
        {
            ConversationId = conversationId,
            SenderId = memberId,
            Content = "See https://example.com/image?q=1.",
            Type = Connext.Shared.DTOs.Conversations.MessageType.Text
        });
        await context.SaveChangesAsync();
        var service = new ConversationFileService(context, new TestFileStorage(), new TestChatNotifier());

        var links = await service.GetMediaAsync(memberId, conversationId, "Link");
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            service.GetMediaAsync(nonMemberId, conversationId, "Link"));
        await Assert.ThrowsAsync<ArgumentException>(() =>
            service.GetMediaAsync(memberId, conversationId, "Unknown"));

        var link = Assert.Single(links);
        Assert.Equal("Link", link.Kind);
        Assert.Equal("https://example.com/image?q=1", link.LinkUrl);
    }

    [Fact]
    public async Task UploadAsync_EnforcesLargeFileLimitBeforeWritingToStorage()
    {
        using var context = CreateContext();
        var memberId = Guid.NewGuid();
        var conversationId = Guid.NewGuid();
        SeedConversation(context, memberId, conversationId);
        var storage = new TestFileStorage();
        var service = new ConversationFileService(context, storage, new TestChatNotifier());
        var tooLarge = new TestFormFile("video.mp4", ConversationFileService.MaxVideoBytes + 1);

        await Assert.ThrowsAnyAsync<InvalidOperationException>(() =>
            service.UploadAsync(memberId, conversationId, tooLarge, CancellationToken.None));

        Assert.Null(storage.ContentType);
        Assert.Empty(await context.MediaAssets.ToListAsync());
    }

    [Fact]
    public async Task UploadAsync_EnforcesImageLimitAndAcceptsExactBoundary()
    {
        using var context = CreateContext();
        var memberId = Guid.NewGuid();
        var conversationId = Guid.NewGuid();
        SeedConversation(context, memberId, conversationId);
        var storage = new TestFileStorage();
        var service = new ConversationFileService(context, storage, new TestChatNotifier());
        var pngHeader = new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 };

        var uploaded = await service.UploadAsync(
            memberId,
            conversationId,
            new TestFormFile("photo.png", ConversationFileService.MaxImageBytes, pngHeader),
            CancellationToken.None);
        Assert.Equal("Image", uploaded.Media!.Kind);

        await Assert.ThrowsAnyAsync<InvalidOperationException>(() => service.UploadAsync(
            memberId,
            conversationId,
            new TestFormFile("large.png", ConversationFileService.MaxImageBytes + 1, pngHeader),
            CancellationToken.None));
        Assert.Single(await context.MediaAssets.ToListAsync());
    }

    [Fact]
    public async Task UploadAsync_AcceptsVideoAndDocumentAtOneHundredMegabytes()
    {
        using var context = CreateContext();
        var memberId = Guid.NewGuid();
        var conversationId = Guid.NewGuid();
        SeedConversation(context, memberId, conversationId);
        var service = new ConversationFileService(context, new TestFileStorage(), new TestChatNotifier());

        await service.UploadAsync(
            memberId,
            conversationId,
            new TestFormFile("video.mp4", ConversationFileService.MaxVideoBytes),
            CancellationToken.None);
        await service.UploadAsync(
            memberId,
            conversationId,
            new TestFormFile(
                "notes.txt",
                ConversationFileService.MaxDocumentBytes,
                System.Text.Encoding.ASCII.GetBytes("plain text")),
            CancellationToken.None);
        await Assert.ThrowsAnyAsync<InvalidOperationException>(() => service.UploadAsync(
            memberId,
            conversationId,
            new TestFormFile(
                "oversize.txt",
                ConversationFileService.MaxDocumentBytes + 1,
                System.Text.Encoding.ASCII.GetBytes("plain text")),
            CancellationToken.None));

        Assert.Equal(2, await context.MediaAssets.CountAsync());
    }

    [Fact]
    public async Task DownloadInfoAsync_RequiresConversationMembership()
    {
        using var context = CreateContext();
        var memberId = Guid.NewGuid();
        var nonMemberId = Guid.NewGuid();
        var conversationId = Guid.NewGuid();
        SeedConversation(context, memberId, conversationId);
        var asset = new MediaAsset
        {
            Id = Guid.NewGuid(),
            ConversationId = conversationId,
            UploadedById = memberId,
            ObjectKey = $"{conversationId:N}/image.png",
            FileName = "image.png",
            Extension = ".png",
            ContentType = "image/png",
            Kind = MediaKind.Image,
            Size = 9
        };
        context.MediaAssets.Add(asset);
        await context.SaveChangesAsync();
        var service = new ConversationFileService(context, new TestFileStorage(), new TestChatNotifier());

        Assert.Null(await service.GetDownloadInfoAsync(nonMemberId, conversationId, asset.Id));
        Assert.Equal(("image.png", 9L), await service.GetDownloadInfoAsync(memberId, conversationId, asset.Id));
    }

    private static AppDbContext CreateContext() =>
        new(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options);

    private static void SeedConversation(AppDbContext context, Guid memberId, Guid conversationId)
    {
        var user = new User
        {
            Id = memberId,
            PhoneNumber = "+84901234567",
            DisplayName = "Member",
            PasswordHash = "test"
        };
        context.Users.Add(user);
        context.Conversations.Add(new Conversation { Id = conversationId, CreatedById = memberId });
        context.ConversationMembers.Add(new ConversationMember
        {
            ConversationId = conversationId,
            UserId = memberId
        });
        context.SaveChanges();
    }

    private static IFormFile CreateFormFile(byte[] bytes, string fileName, string contentType)
    {
        var stream = new MemoryStream(bytes);
        return new FormFile(stream, 0, stream.Length, "file", fileName)
        {
            Headers = new HeaderDictionary(),
            ContentType = contentType
        };
    }

    private sealed class TestFileStorage : IFileStorage
    {
        public string? ContentType { get; private set; }

        public Task UploadAsync(
            string objectKey,
            Stream content,
            long size,
            string contentType,
            CancellationToken cancellationToken)
        {
            ContentType = contentType;
            return Task.CompletedTask;
        }

        public Task DownloadAsync(string objectKey, Stream destination, CancellationToken cancellationToken) =>
            Task.CompletedTask;

        public Task DeleteAsync(string objectKey, CancellationToken cancellationToken) =>
            Task.CompletedTask;
    }

    private sealed class TestChatNotifier : IChatNotifier
    {
        public List<MessageResponseDto> SentMessages { get; } = [];

        public Task ConversationCreatedAsync(Guid userId, ConversationSummaryDto conversation) => Task.CompletedTask;
        public Task ConversationMemberAddedAsync(Guid userId, ConversationSummaryDto conversation) => Task.CompletedTask;
        public Task ConversationMembersRemovedAsync(Guid conversationId, IReadOnlyCollection<Guid> removedUserIds,
            IReadOnlyCollection<Guid> remainingUserIds) => Task.CompletedTask;
        public Task ConversationRenamedAsync(Guid conversationId, string name) => Task.CompletedTask;
        public Task ConversationMemberRoleChangedAsync(Guid conversationId, Guid memberId, string role) => Task.CompletedTask;
        public Task GroupAvatarUpdatedAsync(Guid conversationId, string? avatarUrl) => Task.CompletedTask;
        public Task MessageReactionAddedAsync(Guid conversationId, Guid messageId, Guid userId, string emoji) => Task.CompletedTask;
        public Task MessageReactionRemovedAsync(Guid conversationId, Guid messageId, Guid userId, string emoji) => Task.CompletedTask;
        public Task MessagePinnedAsync(Guid conversationId, Guid messageId, Guid userId) => Task.CompletedTask;
        public Task MessageUnpinnedAsync(Guid conversationId, Guid messageId, Guid userId) => Task.CompletedTask;
        public Task CallHistoryRecordedAsync(Guid conversationId, MessageResponseDto message) => Task.CompletedTask;
        public Task PollCreatedAsync(Guid conversationId, MessageResponseDto message) => Task.CompletedTask;
        public Task PollVotedAsync(Guid conversationId, PollVoteUpdateDto update) => Task.CompletedTask;

        public Task MessageSentAsync(Guid conversationId, MessageResponseDto message)
        {
            SentMessages.Add(message);
            return Task.CompletedTask;
        }

        public Task MessagesReadAsync(Guid conversationId, Guid readerId, DateTime readAt) => Task.CompletedTask;
    }

    private sealed class TestFormFile(
        string fileName,
        long length,
        byte[]? content = null) : IFormFile
    {
        public string ContentDisposition => string.Empty;
        public string ContentType => "video/mp4";
        public IHeaderDictionary Headers { get; } = new HeaderDictionary();
        public long Length => length;
        public string Name => "file";
        public string FileName => fileName;
        public void CopyTo(Stream target) => OpenReadStream().CopyTo(target);
        public Task CopyToAsync(Stream target, CancellationToken cancellationToken = default) =>
            OpenReadStream().CopyToAsync(target, cancellationToken);
        public Stream OpenReadStream() =>
            new MemoryStream(content ?? [0, 0, 0, 24, 102, 116, 121, 112, 0, 0, 0, 0]);
    }
}
