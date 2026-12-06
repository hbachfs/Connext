import { useTranslation } from 'react-i18next';
import { Skeleton, ThemedSkeleton } from './SkeletonThemeProvider.jsx';
import './skeleton.css';

export default function ConversationListSkeleton({ count = 6 }) {
  const { t } = useTranslation();
  return (
    <ThemedSkeleton>
      <div
        className="cnx-loading-conversations"
        aria-busy="true"
        aria-label={t('Đang tải danh sách hội thoại')}
      >
        {Array.from({ length: count }, (_, index) => (
          <div className="cnx-loading-conversation" key={index}>
            <Skeleton circle width={44} height={44} />
            <div className="cnx-loading-conversation-lines">
              <Skeleton width="58%" height={14} />
              <Skeleton width="82%" height={12} />
            </div>
          </div>
        ))}
      </div>
    </ThemedSkeleton>
  );
}
