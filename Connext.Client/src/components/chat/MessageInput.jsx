import { lazy, Suspense, useRef, useState } from 'react';
import TextareaAutosize from 'react-textarea-autosize';
import { useTranslation } from 'react-i18next';
import Popover from '../ui/Popover.jsx';
import Tooltip from '../ui/Tooltip.jsx';
import './MessageInput.css';

const EmojiPicker = lazy(() => import('./EmojiPicker.jsx'));

export default function MessageInput({
  value,
  inputRef,
  editing = false,
  resolvedTheme,
  onChange,
  onPaste,
  onSend,
  onInsertEmoji,
  onAttach,
  onCreatePoll,
  onCancelEdit,
}) {
  const { t } = useTranslation();
  const [emojiOpen, setEmojiOpen] = useState(false);
  const focusComposerOnClose = useRef(false);

  const handleSend = () => {
    if (!value.trim()) return;
    onSend?.();
    requestAnimationFrame(() => inputRef?.current?.focus());
  };

  const handleKeyDown = (event) => {
    const nativeEvent = event.nativeEvent;
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !nativeEvent.isComposing
    ) {
      event.preventDefault();
      handleSend();
    } else if (event.key === 'Escape' && editing) {
      onCancelEdit?.();
    }
  };

  return (
    <div className="chat-input">
      <Popover
        open={emojiOpen}
        onOpenChange={setEmojiOpen}
        onEscapeKeyDown={() => {
          focusComposerOnClose.current = true;
        }}
        onCloseAutoFocus={(event) => {
          if (focusComposerOnClose.current) {
            event.preventDefault();
            inputRef?.current?.focus();
            focusComposerOnClose.current = false;
          }
        }}
        side="top"
        align="start"
        contentClassName="cnx-emoji-popover-content"
        trigger={
          <Tooltip content={t('Biểu tượng cảm xúc')}>
            <button
              type="button"
              className={`icon-btn ${emojiOpen ? 'active' : ''}`}
              aria-label={t('Chèn biểu tượng cảm xúc')}
              aria-expanded={emojiOpen}
            >
              <i className="bi bi-emoji-smile" aria-hidden="true"></i>
            </button>
          </Tooltip>
        }
      >
        <Suspense
          fallback={
            <div className="emoji-picker-state" role="status">
              {t('Đang tải...')}
            </div>
          }
        >
          <EmojiPicker
            onSelect={(emoji) => {
              onInsertEmoji?.(emoji);
              setEmojiOpen(false);
            }}
            resolvedTheme={resolvedTheme}
          />
        </Suspense>
      </Popover>

      <TextareaAutosize
        ref={inputRef}
        id="msgInput"
        className="chat-box"
        minRows={1}
        maxRows={6}
        maxLength={2000}
        placeholder={t(editing ? 'Nhập nội dung mới...' : 'Nhập tin nhắn (có thể dán ảnh)...')}
        aria-label={t('Nhập tin nhắn')}
        value={value}
        onChange={onChange}
        onPaste={onPaste}
        onKeyDown={handleKeyDown}
      />

      <Tooltip content={t('Tạo bình chọn')}>
        <button
          type="button"
          className="icon-btn"
          aria-label={t('Tạo bình chọn')}
          onClick={onCreatePoll}
        >
          <i className="bi bi-bar-chart-line" aria-hidden="true"></i>
        </button>
      </Tooltip>

      <Tooltip content={t('Đính kèm ảnh hoặc tệp')}>
        <button
          type="button"
          className="icon-btn"
          aria-label={t('Đính kèm ảnh hoặc tệp')}
          onClick={onAttach}
        >
          <i className="bi bi-paperclip" aria-hidden="true"></i>
        </button>
      </Tooltip>

      <Tooltip content={t(editing ? 'Lưu chỉnh sửa' : 'Gửi')}>
        <button
          type="button"
          className="icon-btn send-btn"
          aria-label={t(editing ? 'Lưu chỉnh sửa' : 'Gửi tin nhắn')}
          disabled={!value.trim()}
          onClick={handleSend}
        >
          <i className={`bi ${editing ? 'bi-check-lg' : 'bi-send-fill'}`} aria-hidden="true"></i>
        </button>
      </Tooltip>
    </div>
  );
}
