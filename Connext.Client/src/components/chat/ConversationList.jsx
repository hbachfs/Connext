import { memo, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { selectTotalUnread, useChatStore } from '../../store/chatStore';
import { useUiStore } from '../../store/uiStore';
import * as chatApi from '../../api/chatApi';
import { formatTime, sameId } from '../../utils/format';
import { getErrorMessage } from '../../utils/error';
import Avatar from '../common/Avatar.jsx';
import { ConversationListSkeleton } from '../common/Skeleton.jsx';
import EmptyState from '../common/EmptyState.jsx';
import NetworkErrorState from '../common/NetworkErrorState.jsx';
import { useTranslation } from 'react-i18next';

const ConversationItem = memo(function ConversationItem({ conv, active, onOpenMenu }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const hasUnread = conv.unread > 0;
  const cls = ['conv', active && 'active', hasUnread && 'has-unread'].filter(Boolean).join(' ');

  return (
    <div
      className={cls}
      role="button"
      tabIndex={0}
      aria-current={active ? 'true' : undefined}
      onClick={() => navigate(`/chat/${conv.id}`)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          navigate(`/chat/${conv.id}`);
        }
      }}
    >
      <Avatar item={conv} online={conv.online} />
      <div className="conv-info">
        <div className="conv-name">
          <span className="conv-title-text">
            {conv.pinned && (
              <i
                className="bi bi-pin-angle-fill conv-pin-icon"
                title={t('Đã ghim')}
                aria-hidden="true"
              ></i>
            )}
            {conv.name}
            {conv.muted && (
              <i
                className="bi bi-bell-slash-fill conv-mute-icon"
                title={t('Đã tắt thông báo')}
                aria-hidden="true"
              ></i>
            )}
          </span>
          <small>{formatTime(conv.lastMessage?.time)}</small>
          <button
            type="button"
            className="conv-more"
            title={t('Tùy chọn')}
            aria-label={t('Tùy chọn cho {{name}}', { name: conv.name })}
            onClick={(e) => {
              e.stopPropagation();
              onOpenMenu(e, conv);
            }}
          >
            <i className="bi bi-three-dots" aria-hidden="true"></i>
          </button>
        </div>
        <div className="conv-last">
          <span>{conv.lastMessage?.content || t('Bắt đầu cuộc trò chuyện')}</span>
          {hasUnread && <span className="badge-count">{conv.unread}</span>}
        </div>
      </div>
    </div>
  );
});

export default function ConversationList({ onOpenMenu }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const conversations = useChatStore((s) => s.conversations);
  const conversationsLoading = useChatStore((s) => s.conversationsLoading);
  const conversationsError = useChatStore((s) => s.conversationsError);
  const loadConversations = useChatStore((s) => s.loadConversations);
  const filter = useChatStore((s) => s.filter);
  const setFilter = useChatStore((s) => s.setFilter);
  const keepVisibleId = useChatStore((s) => s.keepVisibleId);
  const currentConvId = useChatStore((s) => s.currentConvId);
  const totalUnread = useChatStore(selectTotalUnread);
  const openModal = useUiStore((s) => s.openModal);
  const archivedCount = conversations.filter((conversation) => conversation.archived).length;

  const [keyword, setKeyword] = useState('');
  const [globalMsgs, setGlobalMsgs] = useState([]);
  const [searchingGlobal, setSearchingGlobal] = useState(false);
  const [globalSearchError, setGlobalSearchError] = useState('');

  const kw = keyword.trim().toLowerCase();

  // Tìm kiếm tin nhắn toàn cục khi gõ >= 2 ký tự
  useEffect(() => {
    if (kw.length < 2) {
      setGlobalMsgs([]);
      setGlobalSearchError('');
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearchingGlobal(true);
      setGlobalSearchError('');
      try {
        const res = await chatApi.searchGlobalMessages(kw);
        if (!Array.isArray(res)) {
          throw new Error(t('Phản hồi tìm kiếm toàn cục chưa đúng schema (TODO(API)).'));
        }
        if (!cancelled) setGlobalMsgs(res);
      } catch (error) {
        if (!cancelled) {
          setGlobalMsgs([]);
          setGlobalSearchError(getErrorMessage(error, t('Không thể tìm kiếm tin nhắn')));
        }
      } finally {
        if (!cancelled) setSearchingGlobal(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [kw]);

  const matchesFilter = (c) => {
    if (filter === 'archived') return Boolean(c.archived);
    if (c.archived) return false;
    if (filter === 'unread') return c.unread > 0 || sameId(c.id, keepVisibleId);
    if (filter === 'read') return !(c.unread > 0);
    return true;
  };

  const visible = conversations.filter(
    (c) =>
      matchesFilter(c) &&
      (!kw ||
        c.name.toLowerCase().includes(kw) ||
        (c.lastMessage?.content || '').toLowerCase().includes(kw)),
  );

  const pill = (key, label) => (
    <button
      type="button"
      className={filter === key ? 'tab-pill active' : 'tab-pill'}
      aria-pressed={filter === key}
      onClick={() => setFilter(key)}
    >
      {label}
    </button>
  );

  const renderContent = () => {
    const showGlobalSearch = kw.length >= 2;
    if (conversationsLoading && conversations.length === 0) {
      return <ConversationListSkeleton />;
    }
    if (conversationsError && conversations.length === 0) {
      return (
        <NetworkErrorState
          compact
          title={t('Không tải được hội thoại')}
          message={conversationsError}
          retrying={conversationsLoading}
          onRetry={loadConversations}
        />
      );
    }
    if (visible.length === 0 && !showGlobalSearch) {
      if (conversations.length === 0 && filter === 'all') {
        return (
          <EmptyState
            compact
            icon="bi-chat-heart"
            title={t('Chưa có cuộc trò chuyện nào')}
            description={t('Kết bạn qua số điện thoại hoặc tạo nhóm để bắt đầu nhắn tin.')}
            actionLabel={t('Thêm bạn ngay')}
            onAction={() => openModal('addFriend')}
          />
        );
      }
      return (
        <EmptyState
          compact
          icon="bi-search"
          title={
            filter === 'unread'
              ? t('Không có tin nhắn chưa đọc')
              : filter === 'archived'
                ? t('Chưa có hội thoại được lưu trữ')
                : t('Không tìm thấy cuộc trò chuyện')
          }
          description={t('Thử từ khóa khác hoặc chuyển về tất cả hội thoại.')}
          actionLabel={filter !== 'all' || kw ? t('Xem tất cả') : undefined}
          onAction={() => {
            setFilter('all');
            setKeyword('');
          }}
        />
      );
    }

    return (
      <>
        {visible.map((c) => (
          <ConversationItem
            key={c.id}
            conv={c}
            active={sameId(c.id, currentConvId)}
            onOpenMenu={onOpenMenu}
          />
        ))}
        {showGlobalSearch && (
          <div className="global-search-section" aria-live="polite">
            <div className="global-search-heading">
              {t('Tin nhắn phù hợp {{countLabel}}', {
                countLabel: searchingGlobal ? `(${t('đang tìm...')})` : `(${globalMsgs.length})`,
              })}
            </div>
            {globalSearchError ? (
              <p className="global-search-error" role="alert">
                {globalSearchError}
              </p>
            ) : globalMsgs.length === 0 && !searchingGlobal ? (
              <p className="global-search-empty">{t('Không tìm thấy tin nhắn phù hợp.')}</p>
            ) : (
              globalMsgs.map((hit) => (
                <button
                  key={`${hit.convId}-${hit.messageId}`}
                  type="button"
                  className="global-search-hit"
                  onClick={() =>
                    navigate(`/chat/${hit.convId}?messageId=${encodeURIComponent(hit.messageId)}`)
                  }
                >
                  <div className="d-flex justify-content-between small fw-semibold">
                    <span>{hit.convName}</span>
                    <span className="text-muted-cnx">{formatTime(hit.time)}</span>
                  </div>
                  <div className="small text-muted-cnx text-truncate">{hit.content}</div>
                </button>
              ))
            )}
          </div>
        )}
      </>
    );
  };

  return (
    <section className="list-panel" aria-label={t('Danh sách hội thoại')}>
      <div className="d-flex align-items-center gap-2 mb-3">
        <label className="search">
          <img src="/assets/search.svg" width="18" alt="" aria-hidden="true" />
          <input
            type="text"
            placeholder={t('Tìm hội thoại hoặc tin nhắn...')}
            aria-label={t('Tìm hội thoại hoặc tin nhắn')}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          {keyword && (
            <button
              type="button"
              className="search-clear-btn"
              aria-label={t('Xóa từ khóa')}
              onClick={() => setKeyword('')}
            >
              <i className="bi bi-x" aria-hidden="true"></i>
            </button>
          )}
        </label>
        <button
          type="button"
          className="icon-btn"
          title={t('Thêm bạn')}
          aria-label={t('Thêm bạn')}
          onClick={() => openModal('addFriend')}
        >
          <img src="/assets/add-friend.svg" width="24" alt="" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="icon-btn"
          title={t('Tạo nhóm')}
          aria-label={t('Tạo nhóm')}
          onClick={() => openModal('addGroup')}
        >
          <img src="/assets/add-group.svg" width="24" alt="" aria-hidden="true" />
        </button>
      </div>

      <div className="d-flex gap-2 flex-wrap">
        {pill('all', t('Tất cả'))}
        {pill('unread', t('Chưa đọc ({{count}})', { count: totalUnread }))}
        {pill('read', t('Đã đọc'))}
        {pill('archived', t('Đã lưu trữ ({{count}})', { count: archivedCount }))}
      </div>

      <div className="mt-3 conv-scroll" id="convList">
        {renderContent()}
      </div>
    </section>
  );
}
