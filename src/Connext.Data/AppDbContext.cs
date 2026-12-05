using Connext.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Connext.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
    {
    }

    public DbSet<User> Users => Set<User>();
    public DbSet<MessageHide> MessageHides => Set<MessageHide>();
    public DbSet<UserSession> UserSessions => Set<UserSession>();
    public DbSet<UserPrivacySetting> UserPrivacySettings => Set<UserPrivacySetting>();
    public DbSet<Friendship> Friendships => Set<Friendship>();
    public DbSet<UserBlock> UserBlocks => Set<UserBlock>();
    public DbSet<Conversation> Conversations => Set<Conversation>();
    public DbSet<ConversationMember> ConversationMembers => Set<ConversationMember>();
    public DbSet<Message> Messages => Set<Message>();
    public DbSet<MessageReceipt> MessageReceipts => Set<MessageReceipt>();
    public DbSet<PasswordResetOtp> PasswordResetOtps => Set<PasswordResetOtp>();
    public DbSet<PasswordResetGrant> PasswordResetGrants => Set<PasswordResetGrant>();
    public DbSet<MediaAsset> MediaAssets => Set<MediaAsset>();
    public DbSet<MessageReaction> MessageReactions => Set<MessageReaction>();
    public DbSet<MessageMention> MessageMentions => Set<MessageMention>();
    public DbSet<Poll> Polls => Set<Poll>();
    public DbSet<PollOption> PollOptions => Set<PollOption>();
    public DbSet<PollVote> PollVotes => Set<PollVote>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<Friendship>(entity =>
        {
            entity.HasKey(f => f.Id);

            entity.HasOne(f => f.Requester)
                  .WithMany()
                  .HasForeignKey(f => f.RequesterId)
                  .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(f => f.Addressee)
                  .WithMany()
                  .HasForeignKey(f => f.AddresseeId)
                  .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(f => new { f.PairUserLowId, f.PairUserHighId }).IsUnique();
        });

        modelBuilder.Entity<User>(entity =>
        {
            entity.HasIndex(u => u.PhoneNumber)
                  .IsUnique();

            entity.HasIndex(u => u.Email)
                  .IsUnique()
                  .HasFilter("[Email] IS NOT NULL");

            entity.Property(u => u.CreatedAt)
                  .HasDefaultValueSql("GETUTCDATE()");
        });

        modelBuilder.Entity<UserBlock>(entity =>
        {
            entity.HasKey(block => new { block.BlockerId, block.BlockedUserId });
            entity.HasOne(block => block.Blocker).WithMany().HasForeignKey(block => block.BlockerId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(block => block.BlockedUser).WithMany().HasForeignKey(block => block.BlockedUserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<Conversation>(entity =>
        {
            entity.HasKey(conversation => conversation.Id);
            entity.Property(conversation => conversation.Name).HasMaxLength(100);
            entity.Property(conversation => conversation.AvatarUrl).HasMaxLength(500);
            entity.HasOne(conversation => conversation.CreatedBy).WithMany().HasForeignKey(conversation => conversation.CreatedById)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasIndex(conversation => conversation.CreatedAt);
        });

        modelBuilder.Entity<ConversationMember>(entity =>
        {
            entity.HasKey(member => new { member.ConversationId, member.UserId });
            entity.HasOne(member => member.Conversation).WithMany(conversation => conversation.Members)
                .HasForeignKey(member => member.ConversationId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(member => member.User).WithMany().HasForeignKey(member => member.UserId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasIndex(member => member.UserId);
        });

        modelBuilder.Entity<Message>(entity =>
        {
            entity.HasKey(message => message.Id);
            entity.Property(message => message.Content).HasMaxLength(4000).IsRequired();
            entity.HasOne(message => message.Conversation).WithMany(conversation => conversation.Messages)
                .HasForeignKey(message => message.ConversationId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(message => message.Sender).WithMany().HasForeignKey(message => message.SenderId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasIndex(message => new { message.ConversationId, message.CreatedAt });
            entity.HasOne(message => message.ReplyToMessage).WithMany()
                .HasForeignKey(message => message.ReplyToMessageId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(message => message.MediaAsset).WithMany()
                .HasForeignKey(message => message.MediaAssetId).OnDelete(DeleteBehavior.Restrict);
            entity.HasIndex(message => message.MediaAssetId).IsUnique()
                .HasFilter("[MediaAssetId] IS NOT NULL");
        });

        modelBuilder.Entity<MessageReaction>(entity =>
        {
            entity.HasKey(reaction => new { reaction.MessageId, reaction.UserId, reaction.Emoji });
            entity.Property(reaction => reaction.Emoji).HasMaxLength(32).IsRequired();
            entity.HasOne(reaction => reaction.Message).WithMany(message => message.Reactions)
                .HasForeignKey(reaction => reaction.MessageId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(reaction => reaction.User).WithMany()
                .HasForeignKey(reaction => reaction.UserId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<MessageMention>(entity =>
        {
            entity.HasKey(mention => new { mention.MessageId, mention.UserId });
            entity.HasOne(mention => mention.Message).WithMany(message => message.Mentions)
                .HasForeignKey(mention => mention.MessageId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(mention => mention.User).WithMany()
                .HasForeignKey(mention => mention.UserId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<Poll>(entity =>
        {
            entity.HasKey(poll => poll.Id);
            entity.Property(poll => poll.Question).HasMaxLength(200).IsRequired();
            entity.HasIndex(poll => poll.MessageId).IsUnique();
            entity.HasOne(poll => poll.Message).WithOne(message => message.Poll)
                .HasForeignKey<Poll>(poll => poll.MessageId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<PollOption>(entity =>
        {
            entity.HasKey(option => option.Id);
            entity.HasAlternateKey(option => new { option.PollId, option.Id });
            entity.Property(option => option.Text).IsRequired();
            entity.HasOne(option => option.Poll).WithMany(poll => poll.Options)
                .HasForeignKey(option => option.PollId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<PollVote>(entity =>
        {
            entity.HasKey(vote => new { vote.PollId, vote.UserId });
            entity.HasOne(vote => vote.Poll).WithMany(poll => poll.Votes)
                .HasForeignKey(vote => vote.PollId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(vote => vote.User).WithMany()
                .HasForeignKey(vote => vote.UserId).OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(vote => vote.Option).WithMany(option => option.Votes)
                .HasForeignKey(vote => new { vote.PollId, vote.OptionId })
                .HasPrincipalKey(option => new { option.PollId, option.Id })
                .OnDelete(DeleteBehavior.NoAction);
        });

        modelBuilder.Entity<MessageReceipt>(entity =>
        {
            entity.HasKey(receipt => new { receipt.MessageId, receipt.UserId });
            entity.HasOne(receipt => receipt.Message).WithMany(message => message.Receipts)
                .HasForeignKey(receipt => receipt.MessageId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(receipt => receipt.User).WithMany().HasForeignKey(receipt => receipt.UserId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<PasswordResetOtp>(entity =>
        {
            entity.HasKey(otp => otp.Id);
            entity.Property(otp => otp.CodeHash).HasMaxLength(64).IsRequired();
            entity.HasOne(otp => otp.User).WithMany().HasForeignKey(otp => otp.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasIndex(otp => new { otp.UserId, otp.CreatedAt });
        });

        modelBuilder.Entity<PasswordResetGrant>(entity =>
        {
            entity.HasKey(grant => grant.TokenId);
            entity.Property(grant => grant.TokenId).HasMaxLength(64);
            entity.HasOne(grant => grant.User).WithMany().HasForeignKey(grant => grant.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<MediaAsset>(entity =>
        {
            entity.HasKey(asset => asset.Id);
            entity.Property(asset => asset.ObjectKey).HasMaxLength(200).IsRequired();
            entity.Property(asset => asset.FileName).HasMaxLength(255).IsRequired();
            entity.Property(asset => asset.Extension).HasMaxLength(16).IsRequired();
            entity.Property(asset => asset.ContentType).HasMaxLength(100).IsRequired();
            entity.HasIndex(asset => new { asset.ConversationId, asset.Kind, asset.CreatedAt });
            entity.HasOne(asset => asset.Conversation).WithMany().HasForeignKey(asset => asset.ConversationId)
                .OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(asset => asset.UploadedBy).WithMany().HasForeignKey(asset => asset.UploadedById)
                .OnDelete(DeleteBehavior.Restrict);
        });

        // Bảng thêm bổ sung cho FE
        modelBuilder.Entity<MessageHide>(entity =>
        {
            entity.HasKey(hide => new { hide.UserId, hide.MessageId });
            entity.HasOne(hide => hide.User).WithMany().HasForeignKey(hide => hide.UserId)
                .OnDelete(DeleteBehavior.Restrict);
            entity.HasOne(hide => hide.Message).WithMany().HasForeignKey(hide => hide.MessageId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<UserSession>(entity =>
        {
            entity.HasKey(session => session.Id);
            entity.Property(session => session.DeviceName).HasMaxLength(200);
            entity.Property(session => session.IpAddress).HasMaxLength(64);
            entity.HasIndex(session => new { session.UserId, session.RevokedAt });
            entity.HasOne(session => session.User).WithMany().HasForeignKey(session => session.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<UserPrivacySetting>(entity =>
        {
            entity.HasKey(setting => setting.UserId);
            entity.Property(setting => setting.OnlineVisibility).HasMaxLength(16);
            entity.Property(setting => setting.WhoCanMessage).HasMaxLength(16);
            entity.Property(setting => setting.WhoCanCall).HasMaxLength(16);
            entity.HasOne(setting => setting.User).WithOne().HasForeignKey<UserPrivacySetting>(setting => setting.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }
}
