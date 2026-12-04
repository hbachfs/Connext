# Connext API

This file documents the FR-12 poll endpoints and SignalR events added for issue #78.
The complete API catalog requested in issue #72 remains in progress.

## Implemented limits

| Resource | Limit |
|---|---:|
| Conversation message content | 2,000 characters |
| Group members | 3–50, including the creator |
| Image uploads | 15 MiB |
| Video and document uploads | 100 MiB each |
| Multipart upload request | 110 MiB |
| Message page size | 1–50 |
| Message reactions | `Like`, `Love`, `Haha`, `Wow`, `Sad`, `Angry` |
| Message recall | Within 24 hours of sending |
| Pinned messages | Up to 5 per conversation |
| Password reset OTP | Expires after 3 minutes; 5 failed attempts lock OTP sending for 30 minutes |
| Re-sending a declined friend request | Wait 24 hours |

In group messages, `@all` mentions every other group member.

## Group polls (FR-12)

All endpoints require a valid JWT bearer token. Polls are available only in group
conversations, and every request is scoped to a conversation the caller belongs to.

| Method | Endpoint | Request | Success response | Errors |
|---|---|---|---|---|
| `POST` | `/api/conversations/{conversationId}/polls` | `{"question":"Where should we meet?","options":["Cafe","Library"]}` | `201 Created`, `PollResponseDto` | `400` invalid question/options or conversation; `401` missing/invalid JWT |
| `GET` | `/api/conversations/{conversationId}/polls/{pollId}` | — | `200 OK`, `PollResponseDto` | `404` poll or group unavailable to caller; `401` missing/invalid JWT |
| `POST` | `/api/conversations/{conversationId}/polls/{pollId}/vote` | `{"optionId":"<option-guid>"}` | `200 OK`, updated `PollResponseDto` | `400` option does not belong to poll or conversation invalid; `401` missing/invalid JWT |

Questions must contain 1–200 characters. A poll must have 2–10 non-empty,
distinct options. A member can have one vote per poll and can change that vote.

`PollResponseDto` contains the poll and message IDs, question, creation time,
option IDs/text, each option's vote count and percentage, total votes, and
`myVoteOptionId` (null until the caller votes). The poll is also included in the
conversation's regular message list as a message with type `Poll`.

Example response:

```json
{
  "id": "poll-guid",
  "conversationId": "conversation-guid",
  "messageId": "message-guid",
  "question": "Where should we meet?",
  "createdAt": "2026-11-27T14:00:00Z",
  "totalVotes": 1,
  "myVoteOptionId": null,
  "options": [
    { "id": "option-guid", "text": "Cafe", "voteCount": 1, "percentage": 100.00 },
    { "id": "option-guid-2", "text": "Library", "voteCount": 0, "percentage": 0 }
  ]
}
```

### SignalR

Events are sent to the conversation room, which contains active connections of
group members:

| Event | Payload | When |
|---|---|---|
| `PollCreated` | `MessageResponseDto` with `type: 4` (`MessageType.Poll`) and a populated `poll` | A member creates a poll |
| `PollVoted` | `{ "poll": PollResponseDto, "userId": "...", "optionId": "..." }` | A member votes or changes their vote |

`PollVoted` carries shared counts and percentages plus the voter and selected
option IDs. `myVoteOptionId` is excluded from that group broadcast because it is
caller-specific; the voter receives it in the HTTP response, and clients can
refresh it with the GET endpoint.

## Conversations: membership, deletion, and message history (issues #95-#97)

Friendship is not required to open a direct chat or add an existing user to a
group. A block in either direction still prevents both operations. New group
creation still requires at least three members including the creator.

Only the group creator/owner can add or remove members, or delete the group.
`DELETE /api/conversations/{conversationId}` removes the group and its messages,
media metadata, and members, then sends `ConversationRemoved` to every former
member. Non-owners receive `403 Forbidden`. The existing SignalR removal event
also removes active connections from the conversation room.

`GET /api/conversations/{conversationId}/messages?pageSize=10` returns
`{ "items": [...], "hasMore": true, "nextCursor": "<message-guid>" }`.
`pageSize` is 1–50. The first request returns the newest messages; pass the
returned cursor as `before` to fetch the next older page:
`GET /api/conversations/{conversationId}/messages?pageSize=10&before=<message-guid>`.
Messages in each page are ordered oldest-to-newest for display. The cursor is
the oldest item in that page; `nextCursor` is null when `hasMore` is false.

In Development, the API idempotently seeds six demo accounts, relationships,
two conversations with 30 messages each, and a sample image and text file in
the private MinIO bucket. See the README for account credentials and setup.

## Registration, user directory, and password policy (issues #91-#94)

`POST /api/auth/register` requires an email, phone number, and display name; it
does not accept a user-supplied password. The email and normalized phone number
must be unique. Connext generates a random password that meets the policy below,
stores only its hash, and sends the temporary password to the email address.
Registration does not create an authenticated session; users log in with their
phone number and the temporary password, then change it on first use.

The response contains `phoneNumber`, `initialPasswordSentByEmail`, and
`message`. If SMTP is unavailable, registration returns `503` and creates no
account, except in Development where the password is written to the API log for
demo use and `initialPasswordSentByEmail` is `false`.

Passwords used for registration, password reset, and password change must be at
least 8 characters and contain an uppercase letter, a lowercase letter, a digit,
and a special character.

Newly registered users receive `mustChangePassword: true` in the authentication
response. Until they change their password, authenticated requests return
`403 Forbidden` with code `password_change_required`; the only allowed request
is `PUT /api/users/me/password`. A successful password change clears the flag.
Existing accounts keep the flag off.

`GET /api/users` requires authentication and returns users other than the
caller. Query parameters are `page` (default `1`), `pageSize` (default `20`,
maximum `100`), and optional `search` (matches display names or an exact phone
number). The response includes `items` (`id`, `displayName`, `avatarUrl`, and
`isOnline`) plus `page`, `pageSize`, and `totalCount`.

## Conversation files, avatars, and read receipts (issues #113–#115)

`POST /api/conversations/{conversationId}/files` accepts a multipart `file`
field from a conversation member. It validates the existing supported formats
and limits (images: 15 MiB; videos/documents: 100 MiB), saves the file, creates
an `Image` or `File` message, and returns `201 Created` with a
`MessageResponseDto`. The response's `media` field contains the original
filename, size, kind, and `downloadUrl`; the same message is broadcast to the
conversation as `ReceiveMessage`.

`PUT /api/users/me/avatar` accepts a multipart `file` field containing a JPG,
PNG, GIF, or WEBP image up to 5 MiB. The server verifies the image signature,
stores it in MinIO, updates the current user's `avatarUrl`, and returns
`{"avatarUrl":"/api/users/{userId}/avatar/{fileName}"}`. Authenticated clients
can load that URL; only the currently registered avatar URL is served.

`POST /api/conversations/{conversationId}/read` updates the caller's read
position and broadcasts `MessagesRead` to the other active conversation
members. Its payload is:

```json
{
  "conversationId": "conversation-guid",
  "readerId": "user-guid",
  "readAt": "2026-12-03T10:00:00Z"
}
```

Conversation message responses include `readByUserIds`, containing members
whose last-read position has passed that message. In a direct conversation
this identifies whether the recipient has read the message; in a group it
identifies each member who has.
