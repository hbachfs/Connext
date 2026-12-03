using Connext.Api.Services;
using Connext.Data;
using Connext.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Connext.Api.Data;

public static class DbSeeder
{
	public const string DemoPassword = "Demo@123";

	// Id cố định: FE/QA có thể ghi cứng trong test, giống nhau trên mọi máy
	private static Guid G(int n) => new($"00000000-0000-0000-0000-{n:D12}");
	public static readonly Guid An = G(1), Binh = G(2), Chi = G(3), Dung = G(4), Em = G(5), Phuc = G(6);
	public static readonly Guid DirectConvId = G(101), GroupConvId = G(102);

	private static readonly byte[] TinyPng = Convert.FromBase64String(
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==");

	// hash: truyền đúng hàm băm mà AuthService đang dùng, để đăng nhập được
	public static async Task SeedAsync(AppDbContext db, string webRootPath, Func<string, string> hash)
	{
		await SeedUsersAsync(db, hash);
		await SeedRelationsAsync(db);
		await SeedDirectConversationAsync(db, webRootPath);
		await SeedGroupConversationAsync(db);
	}

	// ---------------------------------------------------------------- tài khoản
	private static async Task SeedUsersAsync(AppDbContext db, Func<string, string> hash)
	{
		var passwordHash = hash(DemoPassword);
		var users = new (Guid Id, string Name, string Login)[]
		{
			(An, "Nguyễn Văn An", "an"), (Binh, "Trần Thị Bình", "binh"), (Chi, "Lê Minh Chi", "chi"),
			(Dung, "Phạm Quốc Dũng", "dung"), (Em, "Hoàng Thu Em", "em"), (Phuc, "Vũ Hữu Phúc", "phuc")
		};

		var existing = (await db.Users.Select(u => u.Id).ToListAsync()).ToHashSet();
		var i = 0;
		foreach (var (id, name, login) in users)
		{
			i++;
			if (existing.Contains(id)) continue;
			db.Users.Add(new User
			{
				Id = id,
				FullName = name,
				Phone = $"09000000{i:D2}",
				Email = $"{login}@demo.local",
				PasswordHash = passwordHash
			});
		}
		await db.SaveChangesAsync();
	}

	// ---------------------------------------------------------------- bạn bè, lời mời, chặn
	private static async Task SeedRelationsAsync(AppDbContext db)
	{
		async Task Friend(Guid req, Guid addr, FriendshipStatus status)
		{
			if (await db.Friendships.AnyAsync(f =>
					(f.RequesterId == req && f.AddresseeId == addr) || (f.RequesterId == addr && f.AddresseeId == req)))
				return;
			db.Friendships.Add(new Friendship
			{
				RequesterId = req,
				AddresseeId = addr,
				PairUserLowId = req.CompareTo(addr) < 0 ? req : addr,
				PairUserHighId = req.CompareTo(addr) < 0 ? addr : req,
				Status = status
			});
		}

		await Friend(An, Binh, FriendshipStatus.Accepted);
		await Friend(An, Chi, FriendshipStatus.Accepted);
		await Friend(An, Dung, FriendshipStatus.Accepted);
		await Friend(Binh, Chi, FriendshipStatus.Accepted);
		await Friend(Em, An, FriendshipStatus.Pending);          // lời mời đang chờ: em -> an

		if (!await db.UserBlocks.AnyAsync(b => b.BlockerId == An && b.BlockedUserId == Phuc))
			db.UserBlocks.Add(new UserBlock { BlockerId = An, BlockedUserId = Phuc });   // an chặn phuc

		await db.SaveChangesAsync();
	}

	// ---------------------------------------------------------------- hội thoại 1-1 an <-> binh
	private static async Task SeedDirectConversationAsync(AppDbContext db, string webRootPath)
	{
		if (await db.Conversations.AnyAsync(c => c.Id == DirectConvId)) return;   // đã seed

		var imgSize = EnsureFile(webRootPath, "demo-anh.png", TinyPng);
		var fileSize = EnsureFile(webRootPath, "demo-tai-lieu.txt",
			System.Text.Encoding.UTF8.GetBytes("Tài liệu mẫu cho demo Connext.\n"));

		var conv = new Conversation
		{
			Id = DirectConvId,
			IsGroup = false,
			CreatedById = An,
			DirectKey = DirectConversationService.BuildKey(An, Binh),
			Members =
			{
				new ConversationMember { UserId = An },
				new ConversationMember { UserId = Binh }
			}
		};
		db.Conversations.Add(conv);

		string[] lines =
		{
			"Chào Bình, hôm nay họp lúc mấy giờ?", "Chào An, 9 giờ sáng nhé.", "Ok, mình chuẩn bị slide.",
			"Bạn nhớ gửi báo cáo tuần trước nha.", "Mình gửi rồi, bạn xem email.", "Thấy rồi, cảm ơn bạn!",
			"Cuối tuần bạn rảnh không?", "Chắc rảnh, có việc gì vậy?", "Gửi bạn ảnh sơ đồ nè.",
			"Đẹp quá, nhìn rõ luôn.", "Mình cũng nghĩ vậy.", "Tối nay đi ăn không?",
			"Đi chứ, quán cũ nhé.", "Gửi bạn file ghi chú cuộc họp.", "Nhận được rồi.",
			"Mai nhớ mang laptop.", "Ok, mình nhớ rồi.", "Bạn đã xem bản demo chưa?",
			"Xem rồi, chạy mượt lắm.", "Tuyệt, vậy chốt phương án này.", "Mai gặp nhau nhé!",
			"Hẹn gặp, bạn nhớ ngủ sớm.", "Bình ơi, bạn còn đó không?", "Mình đây, có gì không?",
			"Nhắc bạn nộp bài trước 5 giờ chiều.", "Ừ, cảm ơn An nhiều nhé!"
		};

		var start = DateTime.UtcNow.Date.AddDays(-3).AddHours(8);
		var msgs = new List<Message>();
		for (var i = 0; i < lines.Length; i++)
		{
			var sender = i % 2 == 0 ? An : Binh;
			var isImage = i == 8;
			var isFile = i == 13;
			msgs.Add(new Message
			{
				ConversationId = DirectConvId,
				SenderId = sender,
				Type = isImage ? "image" : isFile ? "file" : "text",
				Content = lines[i],
				FileUrl = isImage ? "/uploads/demo-anh.png" : isFile ? "/uploads/demo-tai-lieu.txt" : null,
				FileName = isImage ? "anh-mau.png" : isFile ? "tai-lieu-mau.txt" : null,
				FileSize = isImage ? imgSize : isFile ? fileSize : null,
				CreatedAt = start.AddMinutes(i * 37),
				Status = i < lines.Length - 3 ? "Seen" : "Sent"      // 3 tin cuối chưa đọc
			});
		}
		db.Messages.AddRange(msgs);
		await db.SaveChangesAsync();   // có Id thật cho các bước dưới

		msgs[5].ReplyToMessageId = msgs[2].Id;                                          // trả lời
		db.MessageReactions.Add(new MessageReaction { MessageId = msgs[3].Id, UserId = Binh, Emoji = "Love" });
		db.MessagePins.Add(new MessagePin
		{
			MessageId = msgs[19].Id,
			ConversationId = DirectConvId,
			PinnedById = An,
			PinnedAt = msgs[19].CreatedAt.AddMinutes(1)
		});

		// an đã đọc đến trước 3 tin cuối: binh có 3 tin chưa đọc phía an
		foreach (var m in conv.Members.Where(m => m.UserId == An))
			m.LastReadMessageId = msgs[^4].Id;
		foreach (var m in conv.Members.Where(m => m.UserId == Binh))
			m.LastReadMessageId = msgs[^1].Id;

		await db.SaveChangesAsync();
	}

	// ---------------------------------------------------------------- nhóm an (Admin), binh, chi
	private static async Task SeedGroupConversationAsync(AppDbContext db)
	{
		if (await db.Conversations.AnyAsync(c => c.Id == GroupConvId)) return;

		var joined = DateTime.UtcNow.Date.AddDays(-2);
		var conv = new Conversation
		{
			Id = GroupConvId,
			IsGroup = true,
			Name = "Nhóm Demo",
			CreatedById = An,
			Members =
			{
				new ConversationMember { UserId = An, Role = "Admin", JoinedAt = joined },
				new ConversationMember { UserId = Binh, Role = "Member", JoinedAt = joined.AddMinutes(1) },
				new ConversationMember { UserId = Chi, Role = "Member", JoinedAt = joined.AddMinutes(2) }
			}
		};
		db.Conversations.Add(conv);

		(Guid Sender, string Text)[] lines =
		{
			(An, "Chào cả nhóm, mình lập nhóm để làm đồ án nhé."), (Binh, "Ok An, mình tham gia."),
			(Chi, "Mình cũng vào rồi."), (An, "Mình chia việc: Bình làm giao diện, Chi làm báo cáo."),
			(Binh, "Ok, giao diện để mình."), (Chi, "Báo cáo để mình lo."), (An, "Cuối tuần họp online nhé."),
			(Binh, "Mấy giờ vậy An?"), (An, "8 giờ tối thứ Bảy."), (Chi, "Mình rảnh."),
			(An, "@Bình bạn cập nhật tiến độ giao diện giúp mình."), (Binh, "Xong 70% rồi."),
			(Chi, "Mình gửi dàn ý báo cáo trong nhóm."), (An, "Tốt lắm, cảm ơn cả nhóm."),
			(Binh, "Mai mình demo thử nhé."), (Chi, "Ok, mình ủng hộ.")
		};

		var start = joined.AddHours(9);
		var msgs = new List<Message>();
		for (var i = 0; i < lines.Length; i++)
		{
			var m = new Message
			{
				ConversationId = GroupConvId,
				SenderId = lines[i].Sender,
				Type = "text",
				Content = lines[i].Text,
				CreatedAt = start.AddMinutes(i * 41),
				Status = "Seen"
			};
			if (i == 10) m.Mentions.Add(new MessageMention { UserId = Binh });   // @mention
			msgs.Add(m);
		}
		db.Messages.AddRange(msgs);
		await db.SaveChangesAsync();

		foreach (var m in conv.Members) m.LastReadMessageId = msgs[^1].Id;
		await db.SaveChangesAsync();
	}

	// Tạo file mẫu nếu chưa có, trả về kích thước thật (ChatHub.GetUploadSize cũng đọc kích thước thật)
	private static long EnsureFile(string webRootPath, string name, byte[] content)
	{
		var dir = Path.Combine(webRootPath, "uploads");
		Directory.CreateDirectory(dir);
		var path = Path.Combine(dir, name);
		if (!File.Exists(path)) File.WriteAllBytes(path, content);
		return new FileInfo(path).Length;
	}
}