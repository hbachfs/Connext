import { useMemo, useState } from 'react';
import { useChatStore } from '../../store/chatStore';
import { toast } from '../../store/uiStore';
import { sendMessage as sendMessageToHub } from '../../services/signalr';
import * as chatApi from '../../api/chatApi';
import { fetchConversationFile } from '../../api/mediaApi';
import { getErrorMessage } from '../../utils/error';
import { sameId } from '../../utils/format';
import Avatar from '../common/Avatar.jsx';
import ModalDialog from '../common/ModalDialog.jsx';
import LoadingButton from '../common/LoadingButton.jsx';
import { useTranslation } from 'react-i18next';

export default function ForwardModal({ message, onClose }) {
  const { t } = useTranslation();
  const conversations = useChatStore((s) => s.conversations);

  const [keyword, setKeyword] = useState('');
  const [selected, setSelected] = useState([]);
  const [sending, setSending] = useState(false);

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return conversations.filter((c) => !kw || c.name.toLowerCase().includes(kw));
  }, [conversations, keyword]);

  const toggle = (id) =>
    setSelected((cur) =>
      cur.some((x) => sameId(x, id)) ? cur.filter((x) => !sameId(x, id)) : [...cur, id],
    );

  const handleForward = async (e) => {
    e.preventDefault();
    if (!message || selected.length === 0 || sending) return;
    // Ảnh/file: tải file gốc rồi gửi lại vào từng hội thoại (POST /Conversations/{id}/files)
    const mediaId = message.mediaId ?? message.fileId;
    const isMedia = ['image', 'file'].includes(message.type) && mediaId;
    if (message.type !== 'text' && !isMedia) {
      toast.warning(t('Chỉ chuyển tiếp được tin chữ, ảnh và file.'));
      return;
    }

    const content = message.content;
    if (!isMedia && !content) {
      toast.error(t('Tin nhắn này không có nội dung để chuyển tiếp'));
      return;
    }

    setSending(true);
    let forwardedCount = 0;
    try {
      const file = isMedia
        ? await fetchConversationFile(
            message.conversationId,
            mediaId,
            message.fileName || message.content,
          )
        : null;
      for (const targetId of selected) {
        if (file) {
          await chatApi.uploadFile(targetId, file);
        } else {
          const sent = await sendMessageToHub(targetId, {
            id: `forward-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            type: 'text',
            content,
            mentionedUserIds: [],
          });
          if (!sent) throw new Error(t('Không thể chuyển tiếp tới một hoặc nhiều cuộc trò chuyện'));
        }
        forwardedCount += 1;
      }
      await useChatStore.getState().loadConversations();
      toast.success(t('Đã chuyển tiếp tới {{count}} cuộc trò chuyện', { count: selected.length }));
      setSelected([]);
      setKeyword('');
      onClose();
    } catch (err) {
      const message = getErrorMessage(err, t('Chuyển tiếp thất bại'));
      if (forwardedCount > 0) {
        await useChatStore.getState().loadConversations();
        toast.warning(
          t('Đã chuyển tiếp {{sent}}/{{total}} cuộc trò chuyện. {{message}}', {
            sent: forwardedCount,
            total: selected.length,
            message,
          }),
        );
      } else {
        toast.error(message);
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <ModalDialog
      open={Boolean(message)}
      onClose={onClose}
      overlayId="forwardModal"
      ariaLabel={t('Chuyển tiếp tin nhắn')}
      className="add-group-box"
    >
      <form className="add-group-form" onSubmit={handleForward}>
        <div className="group-head">
          <h5 className="group-title">{t('Chuyển tiếp tin nhắn')}</h5>
          <button
            type="button"
            className="icon-btn modal-close-x"
            aria-label={t('Đóng')}
            onClick={onClose}
          >
            <i className="bi bi-x-lg" aria-hidden="true"></i>
          </button>
        </div>

        <div className="px-3">
          <div className="forward-preview" title={message?.content}>
            {message?.type === 'image' ? `[${t('Hình ảnh')}]` : message?.content}
          </div>
          <label className="search">
            <img src="/assets/search.svg" width="16" alt="" aria-hidden="true" />
            <input
              type="text"
              placeholder={t('Tìm cuộc trò chuyện...')}
              data-autofocus
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </label>
        </div>

        <div className="group-list">
          {filtered.length === 0 ? (
            <p className="conv-empty my-4">{t('Không có cuộc trò chuyện phù hợp')}</p>
          ) : (
            filtered.map((c) => (
              <label className="group-item" key={c.id}>
                <input
                  type="checkbox"
                  className="form-check-input rounded-circle"
                  checked={selected.some((x) => sameId(x, c.id))}
                  onChange={() => toggle(c.id)}
                />
                <Avatar item={c} />
                <span className="text-truncate">{c.name}</span>
              </label>
            ))
          )}
        </div>

        <div className="group-foot">
          <button type="button" className="btn btn-gray" onClick={onClose}>
            {t('Hủy')}
          </button>
          <LoadingButton
            type="submit"
            className="btn btn-primary"
            disabled={selected.length === 0}
            loading={sending}
            loadingText={t('Đang gửi...')}
          >
            {t('Chuyển tiếp ({{count}})', { count: selected.length })}
          </LoadingButton>
        </div>
      </form>
    </ModalDialog>
  );
}
