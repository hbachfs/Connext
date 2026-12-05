import { useTranslation } from 'react-i18next';
export { default as ConversationListSkeleton } from '../skeleton/ConversationListSkeleton.jsx';
export { default as MessageListSkeleton } from '../skeleton/MessageListSkeleton.jsx';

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
