import {
  Fragment,
  forwardRef,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Virtuoso } from 'react-virtuoso';
import { useNavigate } from 'react-router-dom';
import { useChatStore } from '../../store/chatStore';
import { useFriendStore } from '../../store/friendStore';
import { useCallStore } from '../../store/callStore';
import { useAuthStore } from '../../store/authStore';
import { toast, useUiStore } from '../../store/uiStore';
import * as chatApi from '../../api/chatApi';
import {
  emitReaction,
  emitRecallMessage,
  sendMessage as sendMessageToHub,
  sendTyping,
} from '../../services/signalr';
import { startCall } from '../../services/callService';
import { getErrorMessage } from '../../utils/error';
import {
  ATTACHMENT_ACCEPT,
  formatDateDivider,
  getDateKey,
  isImageAttachment,
  isSameSenderGroup,
  MAX_ATTACHMENTS_PER_BATCH,
  sameId,
  validateAttachment,
} from '../../utils/format';
import Avatar from '../common/Avatar.jsx';
import MessageItem from './MessageItem.jsx';
import ForwardModal from './ForwardModal.jsx';
import PollModal from './PollModal.jsx';
import ConversationInfoPanel from './ConversationInfoPanel.jsx';
import { MessageListSkeleton } from '../common/Skeleton.jsx';
import EmptyState from '../common/EmptyState.jsx';
import NetworkErrorState from '../common/NetworkErrorState.jsx';
import { useTranslation } from 'react-i18next';
import { useDropzone } from 'react-dropzone';
import { compressImage } from '../../utils/compressImage.js';

const EMPTY_TYPING_USERS = [];
const EmojiPicker = lazy(() => import('./EmojiPicker.jsx'));
const INITIAL_FIRST_ITEM_INDEX = 100000;

const MessageList = forwardRef(function MessageList({ className, ...props }, ref) {
  return <div {...props} ref={ref} className={`${className || ''} chat-virtual-list`} />;
});

function MessageListHeader({ context }) {
  return (
    <div className={context.loadStatus ? 'load-status' : 'load-status hidden'}>
      {context.loadStatus === 'loading'
        ? context.t('Đang tải...')
        : context.loadStatus === 'end'
          ? context.t('Đã hết tin nhắn')
          : ''}
    </div>
  );
}

function MessageListFooter({ context }) {
  return (
    <>
      {context.typingUsers.length > 0 && (
        <div className="typing-indicator" aria-live="polite">
          <span className="typing-dots" aria-hidden="true">
            <i></i>
            <i></i>
            <i></i>
          </span>
          <span>
            {context.t('{{users}} đang nhập...', {
              users: context.typingUsers.map((user) => user.name).join(', '),
            })}
          </span>
        </div>
      )}
      <MessageStatus status={context.messageStatus} />
    </>
  );
}

const MESSAGE_LIST_COMPONENTS = {
  List: MessageList,
  Header: MessageListHeader,
  Footer: MessageListFooter,
};

function MessageStatus({ status }) {
  const { t } = useTranslation();
  if (!status || status === 'sending' || status === 'failed')
    return <div className="msg-status"></div>;
  const label = { sent: 'Đã gửi', delivered: 'Đã nhận', seen: 'Đã xem' }[status] ?? 'Đã nhận';
  return <div className="msg-status">{t(label)}</div>;
}

export default function ChatPanel({ onOpenImage, targetMessageId, targetConversationId }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const currentConvId = useChatStore((s) => s.currentConvId);
  const storedConv = useChatStore((s) =>
    s.conversations.find((c) => sameId(c.id, s.currentConvId)),
  );
  // Danh sách hội thoại của BE không có trạng thái online, nên lấy từ danh sách bạn bè
  // (cập nhật realtime qua OnlineChanged): khớp theo recipientId, hoặc tên hội thoại 1-1
  const peerFriend = useFriendStore((s) =>
    storedConv && !storedConv.isGroup
      ? s.friends.find(
          (f) =>
            (storedConv.recipientId && sameId(f.id, storedConv.recipientId)) ||
            (f.name && f.name === storedConv.name),
        )
      : null,
  );
  const conv =
    storedConv && peerFriend && storedConv.online === undefined
      ? {
          ...storedConv,
          online: Boolean(peerFriend.online),
          status: peerFriend.online ? t('Đang hoạt động') : t('Ngoại tuyến'),
        }
      : storedConv;
  const messages = useChatStore((s) => s.messages);
  const pinnedMessages = useChatStore((s) => s.pinnedMessages);
  const hasMore = useChatStore((s) => s.hasMore);
  const isLoading = useChatStore((s) => s.isLoading);
  const messagesError = useChatStore((s) => s.messagesError);
  const loadStatus = useChatStore((s) => s.loadStatus);
  const messageStatus = useChatStore((s) => s.messageStatus);
  const replyTo = useChatStore((s) => s.replyTo);
  const editingMessage = useChatStore((s) => s.editingMessage);
  const typingUsers = useChatStore(
    (s) => s.typingByConv[String(s.currentConvId)] || EMPTY_TYPING_USERS,
  );
  const unreadWhileScrolled = useChatStore((s) => s.unreadWhileScrolled);
  const resolvedTheme = useUiStore((s) => s.resolvedTheme);

  const loadOlder = useChatStore((s) => s.loadOlder);
  const retryLoadMessages = useChatStore((s) => s.retryLoadMessages);
  const addMyMessage = useChatStore((s) => s.addMyMessage);
  const updateMessageUploadProgress = useChatStore((s) => s.updateMessageUploadProgress);
  const replaceMessage = useChatStore((s) => s.replaceMessage);
  const markMessageFailed = useChatStore((s) => s.markMessageFailed);
  const setReplyTo = useChatStore((s) => s.setReplyTo);
  const clearReplyTo = useChatStore((s) => s.clearReplyTo);
  const setEditingMessage = useChatStore((s) => s.setEditingMessage);
  const clearEditingMessage = useChatStore((s) => s.clearEditingMessage);
  const recallMessageLocal = useChatStore((s) => s.recallMessageLocal);
  const deleteMessageLocal = useChatStore((s) => s.deleteMessageLocal);
  const editMessageLocal = useChatStore((s) => s.editMessageLocal);
  const pinMessageLocal = useChatStore((s) => s.pinMessageLocal);
  const unpinMessageLocal = useChatStore((s) => s.unpinMessageLocal);
  const updatePollLocal = useChatStore((s) => s.updatePollLocal);
  const resetUnreadWhileScrolled = useChatStore((s) => s.resetUnreadWhileScrolled);
  const incrementUnreadWhileScrolled = useChatStore((s) => s.incrementUnreadWhileScrolled);
  const inCall = useCallStore((s) => !['idle', 'ended'].includes(s.status));

  const [text, setText] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [matchIdx, setMatchIdx] = useState(0);
  const [pinsExpanded, setPinsExpanded] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [forwardMsg, setForwardMsg] = useState(null);
  const [pollOpen, setPollOpen] = useState(false);
  const [firstItemIndex, setFirstItemIndex] = useState(INITIAL_FIRST_ITEM_INDEX);
  const [infoPanelOpen, setInfoPanelOpen] = useState(false);

  const virtuosoRef = useRef(null);
  const isAtBottomRef = useRef(true);
  const inputRef = useRef(null);
  const typingTimerRef = useRef(0);
  const typingActiveRef = useRef(false);
  const localObjectUrlsRef = useRef(new Set());
  const handledSearchTargetRef = useRef(null);
  const previousMessages = useRef({ convId: null, firstId: null, lastId: null });

  const hasConv = Boolean(conv);

  // Khi chuyển sang chế độ sửa tin nhắn thì đổ nội dung vào ô nhập
  useEffect(() => {
    if (editingMessage) {
      setText(editingMessage.content || '');
      inputRef.current?.focus();
    }
  }, [editingMessage]);

  // Reset trạng thái tìm kiếm / chỉ số ảo hóa khi đổi hội thoại
  useEffect(() => {
    setSearchOpen(false);
    setSearchQuery('');
    setMatchIdx(0);
    setPinsExpanded(false);
    setEmojiOpen(false);
    setShowScrollBottom(false);
    setFirstItemIndex(INITIAL_FIRST_ITEM_INDEX);
    isAtBottomRef.current = true;
    if (!editingMessage) setText('');
  }, [currentConvId]);

  // Đóng EmojiPicker khi bấm ngoài
  useEffect(() => {
    if (!emojiOpen) return;
    const onClick = (e) => {
      if (!e.target.closest('.composer-emoji-wrap')) setEmojiOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setEmojiOpen(false);
      requestAnimationFrame(() => inputRef.current?.focus());
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [emojiOpen]);

  useEffect(
    () => () => {
      clearTimeout(typingTimerRef.current);
      localObjectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      localObjectUrlsRef.current.clear();
    },
    [],
  );

  useEffect(
    () => () => {
      clearTimeout(typingTimerRef.current);
      if (typingActiveRef.current) sendTyping(currentConvId, false);
      typingActiveRef.current = false;
    },
    [currentConvId],
  );

  // Giảm firstItemIndex khi nạp thêm tin cũ để Virtuoso giữ nguyên vị trí cuộn.
  useLayoutEffect(() => {
    const p = previousMessages.current;
    const firstId = messages[0]?.id ?? null;
    const lastMsg = messages[messages.length - 1];
    const lastId = lastMsg?.id ?? null;

    if (p.convId !== currentConvId) {
      setFirstItemIndex(INITIAL_FIRST_ITEM_INDEX);
    } else if (p.firstId !== null && firstId !== p.firstId) {
      const prependedCount = messages.findIndex((message) => sameId(message.id, p.firstId));
      if (prependedCount > 0) {
        setFirstItemIndex((index) => Math.max(1, index - prependedCount));
      }
    } else if (p.lastId !== null && lastId !== p.lastId) {
      if (isAtBottomRef.current) {
        resetUnreadWhileScrolled();
      } else if (!lastMsg?.mine) {
        incrementUnreadWhileScrolled();
      }
    }
    previousMessages.current = { convId: currentConvId, firstId, lastId };
  }, [messages, currentConvId, hasConv, resetUnreadWhileScrolled, incrementUnreadWhileScrolled]);

  const handleAtBottomChange = useCallback(
    (atBottom) => {
      isAtBottomRef.current = atBottom;
      setShowScrollBottom(!atBottom);
      if (atBottom && unreadWhileScrolled > 0) resetUnreadWhileScrolled();
    },
    [resetUnreadWhileScrolled, unreadWhileScrolled],
  );

  const handleAtTopChange = useCallback(
    (atTop) => {
      if (atTop && hasMore && !isLoading && !messagesError) loadOlder();
    },
    [hasMore, isLoading, loadOlder, messagesError],
  );

  const followOutput = useCallback((atBottom) => (atBottom ? 'smooth' : false), []);

  const scrollToBottom = () => {
    virtuosoRef.current?.scrollToIndex({ index: 'LAST', align: 'end', behavior: 'smooth' });
    resetUnreadWhileScrolled();
  };

  const jumpToMessage = useCallback(
    (messageId) => {
      const index = messages.findIndex((message) => sameId(message.id, messageId));
      if (index >= 0) {
        virtuosoRef.current?.scrollToIndex({ index, align: 'center', behavior: 'smooth' });
        setTimeout(() => {
          const element = document.getElementById(`msg-${messageId}`);
          if (!element) return;
          element.classList.add('msg-flash');
          setTimeout(() => element.classList.remove('msg-flash'), 1200);
        }, 250);
      } else {
        toast.info(t('Tin nhắn này chưa nằm trong phạm vi đã tải'));
      }
    },
    [messages, t],
  );

  useEffect(() => {
    if (!targetMessageId) {
      handledSearchTargetRef.current = null;
      return;
    }
    if (!sameId(currentConvId, targetConversationId) || isLoading || hasMore || messagesError) {
      return;
    }
    const targetKey = `${targetConversationId}:${targetMessageId}`;
    if (handledSearchTargetRef.current === targetKey) return;
    handledSearchTargetRef.current = targetKey;

    if (messages.some((message) => sameId(message.id, targetMessageId))) {
      jumpToMessage(targetMessageId);
    } else {
      toast.info(
        t('Tin nhắn nằm ngoài trang đã tải; backend chưa hỗ trợ phân trang theo tin nhắn.'),
      );
    }
  }, [
    currentConvId,
    hasMore,
    isLoading,
    jumpToMessage,
    messages,
    messagesError,
    targetConversationId,
    targetMessageId,
  ]);

  // Tìm kiếm trong hội thoại
  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return messages.filter(
      (m) =>
        !m.recalled &&
        m.type !== 'system' &&
        `${m.content || ''} ${m.fileName || ''}`.toLowerCase().includes(q),
    );
  }, [messages, searchQuery]);

  const activeSearchId = searchMatches[matchIdx]?.id ?? null;

  useEffect(() => {
    if (activeSearchId) jumpToMessage(activeSearchId);
  }, [activeSearchId, jumpToMessage]);

  // Gửi tin hoặc lưu chỉnh sửa
  const handleSendText = async () => {
    const value = text.trim();
    if (!value) return;

    if (editingMessage) {
      const targetId = editingMessage.id;
      try {
        const saved = await chatApi.editMessage(currentConvId, targetId, value);
        editMessageLocal(currentConvId, targetId, saved?.content ?? value, saved?.editedAt);
        setEditingMessage(null);
        setText('');
      } catch (err) {
        toast.error(getErrorMessage(err, t('Không thể chỉnh sửa tin nhắn')));
      }
      return;
    }

    const msg = addMyMessage({ content: value });
    setText('');
    setEmojiOpen(false);
    clearTimeout(typingTimerRef.current);
    typingActiveRef.current = false;
    sendTyping(currentConvId, false);
    if (msg && !(await sendMessageToHub(currentConvId, msg))) {
      toast.error(msg.sendError || t('Không thể gửi tin nhắn'));
    }
  };

  const handleTypingChange = (e) => {
    setText(e.target.value);
    if (!typingActiveRef.current) {
      typingActiveRef.current = true;
      sendTyping(currentConvId, true);
    }
    clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      typingActiveRef.current = false;
      sendTyping(currentConvId, false);
    }, 1400);
  };

  // Xử lý nhiều file/ảnh cùng lúc (từ file picker, drag-drop, hoặc clipboard paste)
  const processFiles = useCallback(
    async (fileList) => {
      const files = Array.from(fileList || []);
      if (files.length === 0) return;

      if (files.length > MAX_ATTACHMENTS_PER_BATCH) {
        toast.warning(
          t('Chỉ có thể gửi tối đa {{count}} tệp mỗi lần', { count: MAX_ATTACHMENTS_PER_BATCH }),
        );
      }

      const batch = files.slice(0, MAX_ATTACHMENTS_PER_BATCH);
      for (const file of batch) {
        const errMsg = validateAttachment(file);
        if (errMsg) {
          toast.error(errMsg);
          continue;
        }
        const isImage = isImageAttachment(file);
        const localUrl = URL.createObjectURL(file);
        const tempMsg = addMyMessage({
          type: isImage ? 'image' : 'file',
          fileName: file.name,
          fileSize: file.size,
          fileUrl: localUrl,
          content: file.name,
          uploadProgress: 0,
        });
        localObjectUrlsRef.current.add(localUrl);
        if (!tempMsg) continue;

        try {
          const uploadFile = isImage ? await compressImage(file) : file;
          const { message: saved, media: uploaded } = await chatApi.uploadFile(
            currentConvId,
            uploadFile,
            (evt) => {
              if (evt.total) {
                const pct = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
                updateMessageUploadProgress(tempMsg.id, pct);
              }
            },
          );
          if (saved) {
            // BE đã tạo tin nhắn: thay tin tạm bằng tin thật, giữ ảnh cục bộ để hiện ngay
            replaceMessage(tempMsg.id, { ...saved, fileUrl: localUrl, uploadProgress: 100 });
            continue;
          }
          if (!uploaded?.id) {
            throw new Error(t('Máy chủ không trả về mã tệp sau khi tải lên'));
          }
          const sendError = t(
            'Đã tải tệp lên nhưng chưa thể gắn vào tin nhắn. TODO(API): SendMessageDto cần mediaId.',
          );
          replaceMessage(tempMsg.id, {
            fileId: uploaded.id,
            fileSize: uploaded.fileSize || uploadFile.size,
            fileName: uploaded.fileName || file.name,
            uploadProgress: 100,
            status: 'failed',
            sendError,
          });
          toast.warning(
            t('Đã tải "{{name}}" lên; chưa thể gửi trong tin nhắn vì API chưa có mediaId.', {
              name: file.name,
            }),
          );
        } catch (err) {
          markMessageFailed(tempMsg.id, getErrorMessage(err, t('Tải tệp thất bại')));
          toast.error(getErrorMessage(err, t('Tải "{{name}}" thất bại', { name: file.name })));
        }
      }
    },
    [
      addMyMessage,
      currentConvId,
      markMessageFailed,
      replaceMessage,
      t,
      updateMessageUploadProgress,
    ],
  );

  const handleDrop = useCallback(
    (acceptedFiles, fileRejections) => {
      fileRejections.forEach(({ file }) => {
        toast.error(validateAttachment(file) || t('Tệp không hợp lệ'));
      });
      void processFiles(acceptedFiles);
    },
    [processFiles, t],
  );
  const { getInputProps, getRootProps, isDragActive, open } = useDropzone({
    accept: ATTACHMENT_ACCEPT,
    multiple: true,
    noClick: true,
    noKeyboard: true,
    onDrop: handleDrop,
  });

  const handlePaste = (e) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageFiles = items
      .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter(Boolean);
    if (imageFiles.length > 0) {
      e.preventDefault();
      processFiles(imageFiles);
    }
  };

  const insertEmoji = (emoji) => {
    const input = inputRef.current;
    if (!input) {
      setText((t) => t + emoji);
      return;
    }
    const start = input.selectionStart ?? text.length;
    const end = input.selectionEnd ?? text.length;
    const next = text.slice(0, start) + emoji + text.slice(end);
    setText(next);
    requestAnimationFrame(() => {
      input.focus();
      const pos = start + emoji.length;
      input.setSelectionRange(pos, pos);
    });
  };

  // Thao tác trên từng tin nhắn
  const handleToggleReaction = useCallback(
    async (messageId, emoji) => {
      const target = useChatStore.getState().messages.find((x) => sameId(x.id, messageId));
      const hadMine = Boolean(target?.reactions?.find((r) => r.emoji === emoji)?.mine);
      try {
        await emitReaction(currentConvId, messageId, emoji, !hadMine);
        const userId = useAuthStore.getState().user?.id;
        if (userId) {
          useChatStore.getState().applyReactionEvent(messageId, userId, emoji, !hadMine);
        }
      } catch (err) {
        toast.error(getErrorMessage(err, t('Không thể thả cảm xúc')));
      }
    },
    [currentConvId],
  );

  const handleRecall = useCallback(
    async (m) => {
      try {
        await emitRecallMessage(currentConvId, m.id);
        recallMessageLocal(currentConvId, m.id);
        toast.info(t('Đã thu hồi tin nhắn'));
      } catch (err) {
        toast.error(getErrorMessage(err, t('Thu hồi tin nhắn thất bại')));
      }
    },
    [currentConvId, recallMessageLocal],
  );

  // Ẩn tin chỉ ở phía mình: lưu ở BE (mọi thiết bị đều ẩn), người khác vẫn thấy
  const handleDeleteForMe = useCallback(
    async (m) => {
      try {
        await chatApi.deleteMessageForMe(currentConvId, m.id);
        deleteMessageLocal(currentConvId, m.id);
        toast.info(t('Đã xóa tin nhắn ở phía bạn'));
      } catch (err) {
        toast.error(getErrorMessage(err, t('Không thể xóa tin nhắn')));
      }
    },
    [currentConvId, deleteMessageLocal],
  );

  const handleTogglePinMsg = useCallback(
    async (m) => {
      try {
        if (m.pinned) {
          await chatApi.unpinMessage(currentConvId, m.id);
          unpinMessageLocal(m.id);
          toast.info(t('Đã bỏ ghim tin nhắn'));
        } else {
          await chatApi.pinMessage(currentConvId, m.id);
          pinMessageLocal(m);
          toast.success(t('Đã ghim tin nhắn'));
        }
      } catch (err) {
        toast.error(getErrorMessage(err, t('Không thể cập nhật ghim tin nhắn')));
      }
    },
    [currentConvId, pinMessageLocal, unpinMessageLocal],
  );

  const handleRetryMsg = useCallback(
    async (m) => {
      useChatStore.getState().markMessageSending(m.id);
      if (!(await sendMessageToHub(currentConvId, m))) {
        toast.error(m.sendError || t('Gửi lại tin nhắn thất bại'));
      }
    },
    [currentConvId],
  );

  const handleVotePoll = useCallback(
    async (messageId, pollId, optionId) => {
      try {
        const updated = await chatApi.votePoll(currentConvId, pollId, optionId);
        if (updated) updatePollLocal(messageId, updated);
        toast.success(t('Đã ghi nhận bình chọn'));
      } catch (err) {
        toast.error(getErrorMessage(err, t('Bình chọn thất bại')));
      }
    },
    [currentConvId, updatePollLocal],
  );

  const handleCall = () =>
    startCall(conv, 'audio').catch((err) => toast.error(getErrorMessage(err, t('Không thể gọi'))));
  const handleVideoCall = () =>
    startCall(conv, 'video').catch((err) =>
      toast.error(getErrorMessage(err, t('Không thể gọi video'))),
    );
  const callDisabled = inCall || Boolean(conv?.isGroup);
  const callHint = conv?.isGroup ? t('Chưa hỗ trợ gọi nhóm') : undefined;

  if (!conv) {
    return (
      <section className="chat-panel chat-panel-empty" aria-label={t('Khung trò chuyện')}>
        <div className="chat-head">
          <div className="mini-logo" aria-hidden="true">
            <i className="fa-regular fa-comment-dots"></i>
          </div>
          <span className="fw-semibold">Connext Web</span>
        </div>
        <EmptyState
          icon="bi-chat-square-text"
          title={t('Chào mừng đến với Connext')}
          description={t(
            'Chọn một cuộc trò chuyện bên trái hoặc kết bạn mới để bắt đầu nhắn tin realtime.',
          )}
        />
      </section>
    );
  }

  return (
    <>
      <section
        {...getRootProps({
          className: `chat-panel ${isDragActive ? 'is-dragging' : ''}`,
          'aria-label': t('Trò chuyện với {{name}}', { name: conv.name }),
          role: 'region',
          tabIndex: -1,
        })}
      >
        <input {...getInputProps({ 'aria-label': t('Đính kèm ảnh hoặc tệp') })} />
        {/* Header */}
        <div className="chat-head">
          <button
            type="button"
            className="icon-btn chat-back-btn"
            aria-label={t('Quay lại danh sách hội thoại')}
            onClick={() => navigate('/chat')}
          >
            <i className="bi bi-arrow-left" aria-hidden="true"></i>
          </button>
          <Avatar item={conv} online={conv.online} />
          <div className="chat-head-meta">
            <div className="fw-bold small text-truncate">{conv.name}</div>
            <div className={conv.online ? 'online-text' : 'text-muted-cnx small'}>
              {conv.status || t('Ngoại tuyến')}
            </div>
          </div>
          <div className="ms-auto d-flex gap-2 gap-md-3">
            <button
              type="button"
              className="icon-btn"
              title={callHint ?? t('Gọi thoại')}
              aria-label={callHint ?? t('Gọi thoại')}
              disabled={callDisabled}
              onClick={handleCall}
            >
              <img src="/assets/phone.svg" height="21" alt="" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-btn"
              title={callHint ?? t('Gọi video')}
              aria-label={callHint ?? t('Gọi video')}
              disabled={callDisabled}
              onClick={handleVideoCall}
            >
              <img src="/assets/camera.svg" height="24" alt="" aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`icon-btn ${searchOpen ? 'active' : ''}`}
              title={t('Tìm tin nhắn')}
              aria-label={t('Tìm tin nhắn trong hội thoại')}
              aria-expanded={searchOpen}
              onClick={() => setSearchOpen((v) => !v)}
            >
              <img src="/assets/chat-search.svg" height="22" alt="" aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`icon-btn ${infoPanelOpen ? 'active' : ''}`}
              title={t('Thông tin hội thoại')}
              aria-label={t('Thông tin hội thoại')}
              aria-expanded={infoPanelOpen}
              onClick={() => setInfoPanelOpen((v) => !v)}
            >
              <i className="bi bi-info-circle" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Thanh tìm kiếm tin nhắn trong hội thoại */}
        {searchOpen && (
          <div className="chat-search-bar" role="search">
            <i className="bi bi-search text-muted-cnx" aria-hidden="true"></i>
            <input
              type="text"
              className="chat-search-input"
              placeholder={t('Tìm trong số tin nhắn đã tải...')}
              aria-label={t('Tìm tin nhắn trong cuộc trò chuyện')}
              autoFocus
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setMatchIdx(0);
              }}
            />
            {searchQuery.trim() && (
              <span className="chat-search-count">
                {searchMatches.length > 0 ? `${matchIdx + 1}/${searchMatches.length}` : '0/0'}
              </span>
            )}
            <button
              type="button"
              className="icon-btn"
              aria-label={t('Kết quả trước')}
              disabled={searchMatches.length === 0}
              onClick={() =>
                setMatchIdx((i) => (i - 1 + searchMatches.length) % searchMatches.length)
              }
            >
              <i className="bi bi-chevron-up" aria-hidden="true"></i>
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={t('Kết quả tiếp theo')}
              disabled={searchMatches.length === 0}
              onClick={() => setMatchIdx((i) => (i + 1) % searchMatches.length)}
            >
              <i className="bi bi-chevron-down" aria-hidden="true"></i>
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={t('Đóng tìm kiếm')}
              onClick={() => {
                setSearchOpen(false);
                setSearchQuery('');
              }}
            >
              <i className="bi bi-x-lg" aria-hidden="true"></i>
            </button>
          </div>
        )}

        {/* Banner tin nhắn ghim */}
        {pinnedMessages.length > 0 && (
          <div className="chat-pin-banner">
            <button
              type="button"
              className="chat-pin-main"
              onClick={() => jumpToMessage(pinnedMessages[0].id)}
            >
              <i className="bi bi-pin-angle-fill text-primary" aria-hidden="true"></i>
              <div className="chat-pin-text">
                <span className="fw-semibold">{t('Tin nhắn đã ghim')}</span>
                <span className="text-truncate">{pinnedMessages[0].content}</span>
              </div>
            </button>
            {pinnedMessages.length > 1 && (
              <button
                type="button"
                className="btn btn-gray btn-sm py-1 px-2"
                onClick={() => setPinsExpanded((v) => !v)}
              >
                +{pinnedMessages.length - 1}
              </button>
            )}
            {pinsExpanded && (
              <div className="chat-pin-dropdown">
                {pinnedMessages.map((p) => (
                  <div key={p.id} className="chat-pin-item">
                    <button
                      type="button"
                      className="chat-pin-jump"
                      onClick={() => jumpToMessage(p.id)}
                    >
                      {p.content}
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      title={t('Bỏ ghim')}
                      aria-label={t('Bỏ ghim tin nhắn')}
                      onClick={() => handleTogglePinMsg({ ...p, pinned: true })}
                    >
                      <i className="bi bi-x" aria-hidden="true"></i>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Danh sách tin nhắn */}
        <div className="chat-body">
          {isLoading && messages.length === 0 ? (
            <MessageListSkeleton />
          ) : messagesError && messages.length === 0 ? (
            <NetworkErrorState
              compact
              title={t('Không tải được tin nhắn')}
              message={messagesError}
              retrying={isLoading}
              onRetry={retryLoadMessages}
            />
          ) : messages.length === 0 ? (
            <EmptyState
              compact
              icon="bi-send"
              title={t('Chưa có tin nhắn nào')}
              description={t('Hãy gửi lời chào để bắt đầu cuộc trò chuyện!')}
            />
          ) : (
            <Virtuoso
              key={String(currentConvId)}
              ref={virtuosoRef}
              className="chat-virtual-scroller"
              style={{ height: '100%', width: '100%' }}
              data={messages}
              firstItemIndex={firstItemIndex}
              initialTopMostItemIndex={{ index: 'LAST', align: 'end' }}
              atBottomThreshold={180}
              atTopThreshold={60}
              atBottomStateChange={handleAtBottomChange}
              atTopStateChange={handleAtTopChange}
              followOutput={followOutput}
              computeItemKey={(_, message) => String(message.id)}
              components={MESSAGE_LIST_COMPONENTS}
              context={{ loadStatus, typingUsers, messageStatus, t }}
              increaseViewportBy={{ top: 300, bottom: 300 }}
              itemContent={(index, message) => {
                const position = index - firstItemIndex;
                const prevMsg = position > 0 ? messages[position - 1] : null;
                const nextMsg = position < messages.length - 1 ? messages[position + 1] : null;
                const showDateChip =
                  !prevMsg || getDateKey(prevMsg.time) !== getDateKey(message.time);
                const isGroupedStart = !prevMsg || !isSameSenderGroup(prevMsg, message);
                const isGroupedEnd = !nextMsg || !isSameSenderGroup(message, nextMsg);

                return (
                  <Fragment>
                    {showDateChip && (
                      <div className="day-chip">{formatDateDivider(message.time)}</div>
                    )}
                    <MessageItem
                      message={message}
                      isGroupedStart={isGroupedStart}
                      isGroupedEnd={isGroupedEnd}
                      isGroupConv={Boolean(conv.isGroup)}
                      isHighlighted={sameId(message.id, activeSearchId)}
                      searchQuery={searchOpen ? searchQuery.trim() : ''}
                      onOpenImage={onOpenImage}
                      onReply={setReplyTo}
                      onForward={setForwardMsg}
                      onEdit={setEditingMessage}
                      onRecall={handleRecall}
                      onDeleteForMe={handleDeleteForMe}
                      onToggleReaction={handleToggleReaction}
                      onTogglePin={handleTogglePinMsg}
                      onRetry={handleRetryMsg}
                      onJumpToMessage={jumpToMessage}
                      onVotePoll={handleVotePoll}
                    />
                  </Fragment>
                );
              }}
            />
          )}

          {messages.length === 0 && (
            <>
              {typingUsers.length > 0 && (
                <div className="typing-indicator" aria-live="polite">
                  <span className="typing-dots" aria-hidden="true">
                    <i></i>
                    <i></i>
                    <i></i>
                  </span>
                  <span>
                    {t('{{users}} đang nhập...', {
                      users: typingUsers.map((user) => user.name).join(', '),
                    })}
                  </span>
                </div>
              )}
              <MessageStatus status={messageStatus} />
            </>
          )}
        </div>

        {/* Nút cuộn xuống tin mới nhất */}
        {showScrollBottom && (
          <button
            type="button"
            className="scroll-bottom-btn"
            aria-label={t('Cuộn xuống tin mới nhất')}
            onClick={scrollToBottom}
          >
            <i className="bi bi-chevron-down" aria-hidden="true"></i>
            {unreadWhileScrolled > 0 && (
              <span className="scroll-bottom-badge">
                {t('{{count}} tin mới', { count: unreadWhileScrolled })}
              </span>
            )}
          </button>
        )}

        {/* Overlay kéo thả file */}
        {isDragActive && (
          <div className="chat-drop-overlay" aria-hidden="true">
            <i className="bi bi-cloud-arrow-up"></i>
            <span>{t('Thả ảnh hoặc tệp vào đây để gửi')}</span>
          </div>
        )}

        {/* Thanh xem trước Reply / Edit */}
        {(replyTo || editingMessage) && (
          <div className="composer-context-bar">
            <div className="composer-context-info">
              <div className="composer-context-title">
                {editingMessage
                  ? t('Đang chỉnh sửa tin nhắn')
                  : t('Đang trả lời {{name}}', {
                      name: replyTo.mine ? t('chính mình') : replyTo.senderName || conv.name,
                    })}
              </div>
              <div className="composer-context-text">
                {(editingMessage || replyTo).type === 'image'
                  ? `[${t('Hình ảnh')}]`
                  : (editingMessage || replyTo).content}
              </div>
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label={t('Hủy')}
              onClick={() => {
                if (editingMessage) {
                  clearEditingMessage();
                  setText('');
                } else {
                  clearReplyTo();
                }
              }}
            >
              <i className="bi bi-x-lg" aria-hidden="true"></i>
            </button>
          </div>
        )}

        {/* Thanh nhập tin nhắn */}
        <div className="chat-input">
          <div className="composer-emoji-wrap">
            <button
              type="button"
              className={`icon-btn ${emojiOpen ? 'active' : ''}`}
              title={t('Biểu tượng cảm xúc')}
              aria-label={t('Chèn biểu tượng cảm xúc')}
              aria-expanded={emojiOpen}
              onClick={() => setEmojiOpen((v) => !v)}
            >
              <i className="bi bi-emoji-smile" aria-hidden="true"></i>
            </button>
            {emojiOpen && (
              <Suspense
                fallback={
                  <div
                    className="emoji-picker-popover emoji-picker-state"
                    role="status"
                    aria-label={t('Chọn biểu tượng cảm xúc')}
                  >
                    {t('Đang tải...')}
                  </div>
                }
              >
                <EmojiPicker
                  onSelect={insertEmoji}
                  resolvedTheme={resolvedTheme}
                  inputRef={inputRef}
                />
              </Suspense>
            )}
          </div>

          <input
            ref={inputRef}
            type="text"
            id="msgInput"
            className="chat-box"
            placeholder={t(
              editingMessage ? 'Nhập nội dung mới...' : 'Nhập tin nhắn (có thể dán ảnh)...',
            )}
            aria-label={t('Nhập tin nhắn')}
            maxLength={2000}
            value={text}
            onChange={handleTypingChange}
            onPaste={handlePaste}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSendText();
              } else if (e.key === 'Escape' && editingMessage) {
                clearEditingMessage();
                setText('');
              }
            }}
          />

          <button
            type="button"
            className="icon-btn"
            title={t('Tạo bình chọn')}
            aria-label={t('Tạo bình chọn')}
            onClick={() => setPollOpen(true)}
          >
            <i className="bi bi-bar-chart-line" aria-hidden="true"></i>
          </button>

          <button
            type="button"
            className="icon-btn"
            title={t('Đính kèm ảnh hoặc tệp')}
            aria-label={t('Đính kèm ảnh hoặc tệp')}
            onClick={open}
          >
            <i className="bi bi-paperclip" aria-hidden="true"></i>
          </button>

          <button
            type="button"
            className="icon-btn send-btn"
            title={t(editingMessage ? 'Lưu chỉnh sửa' : 'Gửi')}
            aria-label={t(editingMessage ? 'Lưu chỉnh sửa' : 'Gửi tin nhắn')}
            disabled={!text.trim()}
            onClick={handleSendText}
          >
            <i
              className={`bi ${editingMessage ? 'bi-check-lg' : 'bi-send-fill'}`}
              aria-hidden="true"
            ></i>
          </button>
        </div>

        <ForwardModal
          message={forwardMsg}
          fromConvId={currentConvId}
          onClose={() => setForwardMsg(null)}
        />
        <PollModal open={pollOpen} convId={currentConvId} onClose={() => setPollOpen(false)} />
      </section>
      {infoPanelOpen && <ConversationInfoPanel onClose={() => setInfoPanelOpen(false)} />}
    </>
  );
}
