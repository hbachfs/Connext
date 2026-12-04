import { useTranslation } from 'react-i18next';

export function ConversationListSkeleton({ count = 6 }) {
  const { t } = useTranslation();
  return (
    <div
      className="cnx-skeleton-list"
      aria-busy="true"
      aria-label={t('Đang tải danh sách hội thoại')}
    >
      {Array.from({ length: count }, (_, i) => (
        <div className="cnx-skeleton-conv" key={i}>
          <div className="cnx-skeleton cnx-skeleton-avatar"></div>
          <div className="cnx-skeleton-lines">
            <div className="cnx-skeleton cnx-skeleton-line w-60"></div>
            <div className="cnx-skeleton cnx-skeleton-line w-85"></div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function MessageListSkeleton({ count = 5 }) {
  const { t } = useTranslation();
  return (
    <div className="cnx-skeleton-msgs" aria-busy="true" aria-label={t('Đang tải tin nhắn')}>
      {Array.from({ length: count }, (_, i) => {
        const mine = i % 2 === 1;
        return (
          <div key={i} className={`cnx-skeleton-msg ${mine ? 'mine' : ''}`}>
            {!mine && <div className="cnx-skeleton cnx-skeleton-msg-avatar"></div>}
            <div className={`cnx-skeleton cnx-skeleton-bubble ${mine ? 'w-45' : 'w-55'}`}></div>
          </div>
        );
      })}
    </div>
  );
}

export function ContactsGridSkeleton({ count = 8 }) {
  const { t } = useTranslation();
  return (
    <div className="friend-grid" aria-busy="true" aria-label={t('Đang tải danh bạ')}>
      {Array.from({ length: count }, (_, i) => (
        <div className="friend-card cnx-skeleton-card" key={i}>
          <div className="cnx-skeleton cnx-skeleton-card-avatar"></div>
          <div className="cnx-skeleton cnx-skeleton-line w-70"></div>
          <div className="cnx-skeleton cnx-skeleton-line w-50"></div>
          <div className="cnx-skeleton cnx-skeleton-btn"></div>
        </div>
      ))}
    </div>
  );
}
