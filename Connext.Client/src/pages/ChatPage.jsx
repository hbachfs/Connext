import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import ConversationList from '../components/chat/ConversationList.jsx';
import ChatPanel from '../components/chat/ChatPanel.jsx';
import ConvMenu from '../components/chat/ConvMenu.jsx';
import ConfirmModal from '../components/common/ConfirmModal.jsx';
import { useChatStore } from '../store/chatStore';
import { toast } from '../store/uiStore';
import * as chatApi from '../api/chatApi';
import { joinConversation } from '../services/signalr';
import { getErrorMessage } from '../utils/error';
import { sameId } from '../utils/format';
import { useTranslation } from 'react-i18next';

const ImageViewer = lazy(() => import('../components/chat/ImageViewer.jsx'));

// Dùng cho cả /home, /chat và /chat/:convId
export default function ChatPage() {
  const { t } = useTranslation();
  const { convId } = useParams();
  const [searchParams] = useSearchParams();
  const targetMessageId = searchParams.get('messageId');
  const navigate = useNavigate();
  const openConversation = useChatStore((s) => s.openConversation);
  const closeConversation = useChatStore((s) => s.closeConversation);
  const removeConversation = useChatStore((s) => s.removeConversation);
  const togglePinLocal = useChatStore((s) => s.togglePinLocal);
  const toggleMuteLocal = useChatStore((s) => s.toggleMuteLocal);
  const toggleArchiveLocal = useChatStore((s) => s.toggleArchiveLocal);
  const markUnreadLocal = useChatStore((s) => s.markUnreadLocal);

  const [menu, setMenu] = useState(null); // { conv, top, left }
  const [viewer, setViewer] = useState(null); // { images, index }
  const [confirmDelete, setConfirmDelete] = useState(null); // conv object
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (convId) {
      openConversation(convId);
      joinConversation(convId).catch((err) => {
        toast.error(getErrorMessage(err, t('Không thể tham gia hội thoại realtime')));
      });
      chatApi.markConversationRead(convId).catch((err) => {
        toast.error(getErrorMessage(err, t('Không thể đánh dấu hội thoại đã đọc')));
      });
    } else {
      closeConversation();
    }
  }, [convId, openConversation, closeConversation]);

  useEffect(() => {
    const close = () => setMenu(null);
    const onKey = (e) => e.key === 'Escape' && setMenu(null);
    document.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', close);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const handleOpenMenu = (e, conv) => {
    e.stopPropagation();
    const isOpen = menu && sameId(menu.conv.id, conv.id);
    if (isOpen) {
      setMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const left = Math.min(rect.left - 4, window.innerWidth - 210);
    const top = Math.min(rect.bottom + 4, window.innerHeight - 210);
    setMenu({ conv, top: Math.max(8, top), left: Math.max(8, left) });
  };

  const handlePinConv = async (conv) => {
    const nextPinned = !conv.pinned;
    togglePinLocal(conv.id);
    try {
      await chatApi.pinConversation(conv.id, nextPinned);
      toast.success(t(nextPinned ? 'Đã ghim hội thoại' : 'Đã bỏ ghim hội thoại'));
    } catch (err) {
      togglePinLocal(conv.id);
      toast.error(getErrorMessage(err, t('Không thể ghim hội thoại')));
    }
  };

  const handleMuteConv = async (conv) => {
    const nextMuted = !conv.muted;
    toggleMuteLocal(conv.id);
    try {
      await chatApi.muteConversation(conv.id, nextMuted);
      toast.success(t(nextMuted ? 'Đã tắt thông báo hội thoại' : 'Đã bật thông báo hội thoại'));
    } catch (err) {
      toggleMuteLocal(conv.id);
      toast.error(getErrorMessage(err, t('Không thể cập nhật thông báo')));
    }
  };

  const handleMarkUnread = async (conv) => {
    try {
      await chatApi.markConversationUnread(conv.id);
      markUnreadLocal(conv.id);
      if (sameId(conv.id, convId)) navigate('/chat');
    } catch (err) {
      toast.error(getErrorMessage(err, t('Không thể đánh dấu chưa đọc')));
    }
  };

  const handleArchiveConv = async (conv) => {
    const archived = !conv.archived;
    try {
      await chatApi.archiveConversation(conv.id, archived);
      toggleArchiveLocal(conv.id);
      if (archived && sameId(conv.id, convId)) navigate('/chat');
      toast.success(t(archived ? 'Đã lưu trữ hội thoại' : 'Đã bỏ lưu trữ hội thoại'));
    } catch (error) {
      toast.error(getErrorMessage(error, t('Không thể lưu trữ hội thoại')));
    }
  };

  const handleDeleteConv = (conv) => {
    setConfirmDelete(conv);
  };

  const confirmDeleteConv = async () => {
    if (!confirmDelete || deleting) return;
    setDeleting(true);
    try {
      await chatApi.deleteConversation(confirmDelete.id);
      removeConversation(confirmDelete.id);
      if (sameId(confirmDelete.id, convId)) navigate('/chat');
      toast.success(t('Đã xóa hội thoại'));
      setConfirmDelete(null);
    } catch (err) {
      toast.error(getErrorMessage(err, t('Xóa hội thoại thất bại')));
    } finally {
      setDeleting(false);
    }
  };

  // Chỉ chuyển qua các ảnh có ID media để viewer tải được bằng JWT.
  const handleOpenImage = useCallback(
    (url, name, selectedMessage) => {
      const msgs = useChatStore.getState().messages;
      const allImages = msgs
        .filter((m) => m.type === 'image' && !m.recalled && m.status !== 'failed')
        .map((m) => ({
          conversationId: m.conversationId ?? convId,
          fileId: m.mediaId ?? m.fileId,
          name: m.fileName,
          url: m.fileUrl?.startsWith('blob:') ? m.fileUrl : undefined,
        }))
        .filter((image) => image.fileId || image.url);
      const selectedFileId = selectedMessage?.mediaId ?? selectedMessage?.fileId;
      const index = selectedFileId
        ? allImages.findIndex((image) => sameId(image.fileId, selectedFileId))
        : -1;

      if (index >= 0) {
        setViewer({ images: allImages, index });
        return;
      }

      setViewer({
        images: [
          selectedFileId
            ? {
                conversationId: selectedMessage?.conversationId ?? convId,
                fileId: selectedFileId,
                name,
              }
            : { url, name },
        ],
        index: 0,
      });
    },
    [convId],
  );

  const handleCloseImage = useCallback(() => setViewer(null), []);
  const handleChangeImageIndex = useCallback(
    (index) => setViewer((v) => (v ? { ...v, index } : null)),
    [],
  );

  return (
    <>
      <div className={`app-content ${convId ? 'has-active-conv' : ''}`}>
        <ConversationList onOpenMenu={handleOpenMenu} />
        <ChatPanel
          onOpenImage={handleOpenImage}
          targetMessageId={targetMessageId}
          targetConversationId={convId}
        />
      </div>
      <ConvMenu
        menu={menu}
        onPin={handlePinConv}
        onMute={handleMuteConv}
        onMarkUnread={handleMarkUnread}
        onArchive={handleArchiveConv}
        onDelete={handleDeleteConv}
      />
      {viewer && (
        <Suspense
          fallback={
            <div className="cnx-image-viewer-status" role="dialog" aria-modal="true">
              <div role="status">{t('Đang tải ảnh...')}</div>
              <button
                type="button"
                className="cnx-image-viewer-close"
                autoFocus
                onKeyDown={(event) => {
                  if (event.key === 'Escape') handleCloseImage();
                }}
                onClick={handleCloseImage}
              >
                {t('Đóng')}
              </button>
            </div>
          }
        >
          <ImageViewer
            viewer={viewer}
            onChangeIndex={handleChangeImageIndex}
            onClose={handleCloseImage}
          />
        </Suspense>
      )}
      <ConfirmModal
        open={Boolean(confirmDelete)}
        title={t('Xóa hội thoại')}
        message={t('Bạn có chắc muốn xóa cuộc trò chuyện với "{{name}}"?', {
          name: confirmDelete?.name,
        })}
        confirmLabel={t('Xóa hội thoại')}
        danger
        loading={deleting}
        onConfirm={confirmDeleteConv}
        onCancel={() => setConfirmDelete(null)}
      />
    </>
  );
}
