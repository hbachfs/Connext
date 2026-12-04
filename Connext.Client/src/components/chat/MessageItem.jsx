import { memo, useEffect, useState } from 'react';
import { formatFileSize, formatFullDateTime, formatTime } from '../../utils/format';
import Linkify from 'linkify-react';
import { downloadConversationFile } from '../../api/mediaApi';
import useAuthedBlobUrl from '../common/useAuthedBlobUrl';
import { toast } from '../../store/uiStore';
import { getErrorMessage } from '../../utils/error';
import { QUICK_REACTIONS } from './reactionOptions.js';
import { useTranslation } from 'react-i18next';

function MessageText({ content, highlight }) {
  const renderWithHighlight = (text) => {
    if (!highlight) return text;
    const escaped = highlight.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const splitRegex = new RegExp(`(${escaped})`, 'gi');
    const lowerHighlight = highlight.toLowerCase();
    const parts = text.split(splitRegex);
    return parts.map((part, idx) =>
      part.toLowerCase() === lowerHighlight ? (
        <mark key={idx} className="msg-highlight">
          {part}
        </mark>
      ) : (
        part
      ),
    );
  };

  return (
    <Linkify
      as="span"
      className="msg-text-content"
      options={{
        defaultProtocol: 'https',
        target: '_blank',
        rel: 'noopener noreferrer',
        className: 'msg-link',
        validate: (value, type) => type === 'url' && /^(?:https?:\/\/|www\.)/i.test(value),
        attributes: { onClick: (event) => event.stopPropagation() },
      }}
    >
      {renderWithHighlight(content || '')}
    </Linkify>
  );
}

function PollCard({ poll, onVote }) {
  const { t } = useTranslation();
  if (!poll) return null;
  const options = poll.options || [];
  const totalVotes = options.reduce((sum, o) => sum + (o.votesCount ?? o.votes ?? 0), 0);

  return (
    <div className="msg-poll">
      <div className="msg-poll-title">
        <i className="bi bi-bar-chart-fill me-1" aria-hidden="true"></i>
        {poll.question}
      </div>
      <div className="msg-poll-options">
        {options.map((opt) => {
          const count = opt.votesCount ?? opt.votes ?? 0;
          const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
          return (
            <button
              key={opt.id}
              type="button"
              className={`msg-poll-opt ${opt.votedByMe ? 'voted' : ''}`}
              onClick={() => onVote(poll.id, opt.id)}
            >
              <span className="msg-poll-bar" style={{ width: `${pct}%` }} aria-hidden="true"></span>
              <span className="msg-poll-opt-text">{opt.text ?? opt.label}</span>
              <span className="msg-poll-opt-count">{count}</span>
            </button>
          );
        })}
      </div>
      <div className="msg-poll-foot">{t('{{count}} votes', { count: totalVotes })}</div>
    </div>
  );
}

function MessageImage({ message, onOpenImage }) {
  const { t } = useTranslation();
  const { url, error, loading } = useAuthedBlobUrl(
    message.conversationId,
    message.mediaId ?? message.fileId,
    message.fileUrl,
  );

  if (loading) return <div className="msg-image-placeholder">{t('Đang tải ảnh...')}</div>;
  if (error || !url) {
    return (
      <div className="msg-image-placeholder">
        {error || t('Ảnh chưa được liên kết với tin nhắn')}
      </div>
    );
  }

  return (
    <img
      src={url}
      alt={message.fileName || t('Hình ảnh')}
      loading="lazy"
      className="msg-image"
      onClick={() => onOpenImage?.(url, message.fileName, message)}
    />
  );
}

const MessageItem = memo(function MessageItem({
  message: m,
  isGroupedStart = true,
  isGroupedEnd = true,
  isGroupConv = false,
  isHighlighted = false,
  searchQuery = '',
  onOpenImage,
  onReply,
  onForward,
  onEdit,
  onRecall,
  onDeleteForMe,
  onToggleReaction,
  onTogglePin,
  onRetry,
  onJumpToMessage,
  onVotePoll,
}) {
  const { t } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [reactOpen, setReactOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen && !reactOpen) return;
    const close = () => {
      setMenuOpen(false);
      setReactOpen(false);
    };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [menuOpen, reactOpen]);

  if (m.type === 'system') {
    return (
      <div className="msg-system" id={`msg-${m.id}`}>
        <span>{m.content}</span>
      </div>
    );
  }

  const fullTime = formatFullDateTime(m.time);
  const hasReactions = Array.isArray(m.reactions) && m.reactions.length > 0;
  const fileId = m.mediaId ?? m.fileId;

  const handleDownload = async () => {
    if (m.fileUrl?.startsWith('blob:')) {
      const anchor = document.createElement('a');
      anchor.href = m.fileUrl;
      anchor.download = m.fileName || 'connext-file';
      anchor.click();
      return;
    }
    if (!fileId) {
      toast.info(t('Tệp chưa được liên kết với tin nhắn theo hợp đồng hiện tại'));
      return;
    }
    try {
      await downloadConversationFile(m.conversationId, fileId, m.fileName);
    } catch (error) {
      toast.error(getErrorMessage(error, t('Không thể tải tệp xuống')));
    }
  };

  let bodyContent;
  if (m.recalled) {
    bodyContent = (
      <span className="msg-recalled">
        <i className="bi bi-arrow-counterclockwise me-1" aria-hidden="true"></i>
        {t('Tin nhắn đã được thu hồi')}
      </span>
    );
  } else if (m.type === 'poll' && m.poll) {
    bodyContent = (
      <PollCard poll={m.poll} onVote={(pollId, optId) => onVotePoll?.(m.id, pollId, optId)} />
    );
  } else if (m.type === 'image') {
    bodyContent = (
      <div className="msg-image-wrap">
        <MessageImage message={m} onOpenImage={onOpenImage} />
        {typeof m.uploadProgress === 'number' && m.uploadProgress < 100 && (
          <div
            className="msg-upload-progress"
            aria-label={t('Đang tải {{percent}}%', { percent: m.uploadProgress })}
          >
            <div className="msg-upload-fill" style={{ width: `${m.uploadProgress}%` }}></div>
          </div>
        )}
      </div>
    );
  } else if (m.type === 'file') {
    bodyContent = (
      <div className="msg-file-wrap">
        <button type="button" onClick={handleDownload} className="msg-file">
          <i className="bi bi-file-earmark-text" aria-hidden="true"></i>
          <div>
            <div>{m.fileName}</div>
            {m.fileSize ? <div className="msg-file-size">{formatFileSize(m.fileSize)}</div> : null}
          </div>
        </button>
        {typeof m.uploadProgress === 'number' && m.uploadProgress < 100 && (
          <div
            className="msg-upload-progress"
            aria-label={t('Đang tải {{percent}}%', { percent: m.uploadProgress })}
          >
            <div className="msg-upload-fill" style={{ width: `${m.uploadProgress}%` }}></div>
          </div>
        )}
      </div>
    );
  } else {
    bodyContent = <MessageText content={m.content} highlight={searchQuery} />;
  }

  const bubbleClasses = [
    'msg',
    m.mine ? 'msg-out' : 'msg-in',
    !isGroupedStart && 'grouped-cont',
    !isGroupedEnd && 'grouped-prev',
    m.recalled && 'is-recalled',
    m.status === 'failed' && 'is-failed',
    isHighlighted && 'is-highlighted',
    m.isNew && 'msg-animate-in',
  ]
    .filter(Boolean)
    .join(' ');

  const actionsBar = !m.recalled && (
    <div className="msg-hover-actions" onClick={(e) => e.stopPropagation()}>
      <div className="msg-action-anchor">
        <button
          type="button"
          className="msg-act-btn"
          title={t('Thả cảm xúc')}
          aria-label={t('Thả cảm xúc')}
          onClick={() => {
            setReactOpen((v) => !v);
            setMenuOpen(false);
          }}
        >
          <i className="bi bi-emoji-smile" aria-hidden="true"></i>
        </button>
        {reactOpen && (
          <div
            className={`msg-react-bar ${m.mine ? 'right' : 'left'}`}
            role="toolbar"
            aria-label={t('Biểu tượng cảm xúc nhanh')}
          >
            {QUICK_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className="msg-react-opt"
                onClick={() => {
                  onToggleReaction?.(m.id, emoji);
                  setReactOpen(false);
                }}
              >
                {emoji}
              </button>
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        className="msg-act-btn"
        title={t('Trả lời')}
        aria-label={t('Trả lời tin nhắn')}
        onClick={() => onReply?.(m)}
      >
        <i className="bi bi-reply" aria-hidden="true"></i>
      </button>

      <div className="msg-action-anchor">
        <button
          type="button"
          className="msg-act-btn"
          title={t('Thêm thao tác')}
          aria-label={t('Thêm thao tác tin nhắn')}
          aria-expanded={menuOpen}
          onClick={() => {
            setMenuOpen((v) => !v);
            setReactOpen(false);
          }}
        >
          <i className="bi bi-three-dots-vertical" aria-hidden="true"></i>
        </button>
        {menuOpen && (
          <div className={`msg-ctx-menu ${m.mine ? 'right' : 'left'}`} role="menu">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onForward?.(m);
                setMenuOpen(false);
              }}
            >
              <i className="bi bi-forward" aria-hidden="true"></i> {t('Chuyển tiếp')}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onTogglePin?.(m);
                setMenuOpen(false);
              }}
            >
              <i className="bi bi-pin-angle" aria-hidden="true"></i>{' '}
              {t(m.pinned ? 'Bỏ ghim' : 'Ghim tin nhắn')}
            </button>
            {m.mine && m.type === 'text' && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onEdit?.(m);
                  setMenuOpen(false);
                }}
              >
                <i className="bi bi-pencil" aria-hidden="true"></i> {t('Chỉnh sửa')}
              </button>
            )}
            {m.mine && (
              <button
                type="button"
                role="menuitem"
                className="danger"
                onClick={() => {
                  onRecall?.(m);
                  setMenuOpen(false);
                }}
              >
                <i className="bi bi-arrow-counterclockwise" aria-hidden="true"></i> {t('Thu hồi')}
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              className="danger"
              onClick={() => {
                onDeleteForMe?.(m);
                setMenuOpen(false);
              }}
            >
              <i className="bi bi-trash" aria-hidden="true"></i> {t('Xóa phía mình')}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  const bubble = (
    <div className="msg-bubble-col">
      {!m.mine && isGroupConv && isGroupedStart && m.senderName && (
        <div className="msg-sender-name">{m.senderName}</div>
      )}

      <div className={bubbleClasses} title={fullTime}>
        {m.replyTo && !m.recalled && (
          <button
            type="button"
            className="msg-reply-quote"
            onClick={() => m.replyTo.id && onJumpToMessage?.(m.replyTo.id)}
          >
            <span className="msg-reply-author">{m.replyTo.senderName || t('Trả lời')}</span>
            <span className="msg-reply-snippet">
              {m.replyTo.type === 'image' ? `[${t('Hình ảnh')}]` : m.replyTo.content}
            </span>
          </button>
        )}

        {bodyContent}

        <div className="msg-meta-row">
          {m.pinned && (
            <i
              className="bi bi-pin-angle-fill msg-pin-flag"
              title={t('Đã ghim')}
              aria-hidden="true"
            ></i>
          )}
          {m.edited && !m.recalled && (
            <span className="msg-edited-flag">({t('đã chỉnh sửa')})</span>
          )}
          <small title={fullTime}>{formatTime(m.time)}</small>
          {m.mine && m.status === 'sending' && (
            <span className="msg-sending-flag" title={t('Đang gửi')}>
              <span
                className="spinner-border spinner-border-sm"
                role="status"
                aria-hidden="true"
              ></span>
            </span>
          )}
        </div>

        {hasReactions && !m.recalled && (
          <div className="msg-reactions-row">
            {m.reactions.map((r) => (
              <button
                key={r.emoji}
                type="button"
                className={`msg-reaction-pill ${r.mine ? 'mine' : ''}`}
                aria-pressed={Boolean(r.mine)}
                onClick={() => onToggleReaction?.(m.id, r.emoji)}
              >
                <span>{r.emoji}</span>
                {r.count > 1 && <span>{r.count}</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {m.mine && m.status === 'failed' && (
        <div className="msg-failed-bar" role="alert">
          <span>{t(m.sendError || 'Gửi thất bại')}</span>
          {m.type === 'text' && (
            <button type="button" className="msg-retry-link" onClick={() => onRetry?.(m)}>
              {t('Gửi lại')}
            </button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div
      id={`msg-${m.id}`}
      className={`msg-line ${m.mine ? 'mine' : 'peer'} ${isGroupedStart ? 'group-start' : 'group-cont'}`}
    >
      {!m.mine && (
        <span
          className={`msg-avatar ${isGroupedEnd ? '' : 'invisible'}`}
          title={m.senderName || ''}
          aria-hidden="true"
        >
          {m.senderName ? m.senderName.trim().charAt(0).toUpperCase() : ''}
        </span>
      )}
      {m.mine && actionsBar}
      {bubble}
      {!m.mine && actionsBar}
    </div>
  );
});

export default MessageItem;
