import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import FormField from '../form/FormField.jsx';
import MessageInput from '../chat/MessageInput.jsx';
import MessageContextMenu from '../chat/MessageContextMenu.jsx';
import MessageItem from '../chat/MessageItem.jsx';
import ImageCropper from '../profile/ImageCropper.jsx';
import ConversationListSkeleton from '../skeleton/ConversationListSkeleton.jsx';
import MessageListSkeleton from '../skeleton/MessageListSkeleton.jsx';
import ProfileSkeleton from '../skeleton/ProfileSkeleton.jsx';
import Tooltip from '../ui/Tooltip.jsx';
import { loginSchema } from '../../schemas/index.js';
import { toast } from '../../store/uiStore.js';
import './UiDemo.css';

export default function UiDemo() {
  const { t } = useTranslation();
  const inputRef = useRef(null);
  const [messages, setMessages] = useState(() => [
    {
      id: 'demo-1',
      mine: false,
      senderName: t('Linh Nguyễn'),
      type: 'text',
      content: t('Chào bạn! Đây là tin nhắn mẫu trong giao diện demo.'),
      time: new Date().toISOString(),
      reactions: [],
    },
    {
      id: 'demo-2',
      mine: true,
      senderName: t('Bạn'),
      type: 'text',
      content: t('Nhấn chuột phải hoặc dùng menu bàn phím để xem thao tác.'),
      time: new Date().toISOString(),
      reactions: [],
    },
  ]);
  const [draft, setDraft] = useState('');
  const [cropOpen, setCropOpen] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginSchema(t)),
    defaultValues: { phone: '', password: '' },
  });

  const notifyAction = (action) =>
    toast.info(t('Demo thao tác: {{action}}', { action: t(action) }));
  const submitDemoForm = () => toast.success(t('Biểu mẫu hợp lệ — không gọi API'));
  const sendDemoMessage = () => {
    const content = draft.trim();
    if (!content) return;
    setMessages((current) => [
      ...current,
      {
        id: `demo-${Date.now()}`,
        mine: true,
        senderName: t('Tôi'),
        type: 'text',
        content,
        time: new Date().toISOString(),
        reactions: [],
      },
    ]);
    setDraft('');
  };

  return (
    <main className="cnx-ui-demo">
      <header className="cnx-ui-demo-header">
        <p>{t('Chỉ dành cho môi trường phát triển')}</p>
        <h1>{t('Thư viện giao diện')}</h1>
        <span>{t('Các thao tác trong trang này không gọi API.')}</span>
      </header>

      <section className="cnx-ui-demo-section">
        <h2>{t('Kiểm tra biểu mẫu đăng nhập')}</h2>
        <form className="cnx-ui-demo-form" noValidate onSubmit={handleSubmit(submitDemoForm)}>
          <FormField
            id="demo-phone"
            label={t('Số điện thoại')}
            error={errors.phone?.message}
            className="mb-3"
          >
            <input
              id="demo-phone"
              type="tel"
              className={`form-control ${errors.phone ? 'is-invalid' : ''}`}
              autoComplete="tel"
              {...register('phone')}
            />
          </FormField>
          <FormField
            id="demo-password"
            label={t('Mật khẩu')}
            error={errors.password?.message}
            className="mb-3"
          >
            <input
              id="demo-password"
              type="password"
              className={`form-control ${errors.password ? 'is-invalid' : ''}`}
              autoComplete="current-password"
              {...register('password')}
            />
          </FormField>
          <button type="submit" className="btn btn-primary">
            {t('Kiểm tra dữ liệu')}
          </button>
        </form>
      </section>

      <section className="cnx-ui-demo-section">
        <h2>{t('Ô soạn tin nhắn')}</h2>
        <MessageInput
          value={draft}
          inputRef={inputRef}
          resolvedTheme="light"
          onChange={(event) => setDraft(event.target.value)}
          onSend={sendDemoMessage}
          onInsertEmoji={(emoji) => setDraft((current) => `${current}${emoji}`)}
          onAttach={() => notifyAction('Đính kèm ảnh hoặc tệp')}
          onCreatePoll={() => notifyAction('Tạo bình chọn')}
        />
      </section>

      <section className="cnx-ui-demo-section">
        <h2>{t('Tin nhắn mẫu — chuột phải để mở menu')}</h2>
        <div className="cnx-ui-demo-messages">
          {messages.map((message) => (
            <MessageContextMenu
              key={message.id}
              message={message}
              onReply={() => notifyAction('Trả lời tin nhắn')}
              onCopy={() => notifyAction('Sao chép')}
              onForward={() => notifyAction('Chuyển tiếp')}
              onTogglePin={() => notifyAction('Ghim tin nhắn')}
              onRecall={() => notifyAction('Thu hồi')}
              onDeleteForMe={() => notifyAction('Xóa phía mình')}
            >
              <MessageItem
                message={message}
                isGroupedStart
                isGroupedEnd
                isHighlighted={false}
                onReply={() => notifyAction('Trả lời tin nhắn')}
                onForward={() => notifyAction('Chuyển tiếp')}
                onRecall={() => notifyAction('Thu hồi')}
                onDeleteForMe={() => notifyAction('Xóa phía mình')}
                onToggleReaction={() => notifyAction('Thả cảm xúc')}
                onTogglePin={() => notifyAction('Ghim tin nhắn')}
              />
            </MessageContextMenu>
          ))}
        </div>
        <Tooltip content={t('Tooltip hỗ trợ chuột và bàn phím')}>
          <button type="button" className="btn btn-gray">
            {t('Di chuột hoặc focus để xem tooltip')}
          </button>
        </Tooltip>
      </section>

      <section className="cnx-ui-demo-section">
        <h2>{t('Cắt ảnh đại diện')}</h2>
        <button type="button" className="btn btn-primary" onClick={() => setCropOpen(true)}>
          {t('Mở công cụ cắt ảnh')}
        </button>
        <ImageCropper
          open={cropOpen}
          aspect={1}
          cropShape="round"
          onCancel={() => setCropOpen(false)}
          onSave={() => {
            setCropOpen(false);
            toast.success(t('Đã cắt ảnh mẫu'));
          }}
        />
      </section>

      <section className="cnx-ui-demo-section">
        <h2>{t('Skeleton khi tải dữ liệu')}</h2>
        <div className="cnx-ui-demo-skeleton-grid">
          <div>
            <h3>{t('Danh sách hội thoại')}</h3>
            <ConversationListSkeleton count={3} />
          </div>
          <div>
            <h3>{t('Danh sách tin nhắn')}</h3>
            <MessageListSkeleton count={3} />
          </div>
          <div>
            <h3>{t('Hồ sơ cá nhân')}</h3>
            <ProfileSkeleton />
          </div>
        </div>
      </section>
    </main>
  );
}
