import { useTranslation } from 'react-i18next';
import { Skeleton, ThemedSkeleton } from './SkeletonThemeProvider.jsx';
import './skeleton.css';

export default function MessageListSkeleton({ count = 5 }) {
  const { t } = useTranslation();
  return (
    <ThemedSkeleton>
      <div className="cnx-loading-messages" aria-busy="true" aria-label={t('Đang tải tin nhắn')}>
        {Array.from({ length: count }, (_, index) => {
          const mine = index % 2 === 1;
          return (
            <div className={`cnx-loading-message ${mine ? 'is-mine' : ''}`} key={index}>
              {!mine && <Skeleton circle width={26} height={26} />}
              <Skeleton width={mine ? '42%' : '52%'} height={42} />
            </div>
          );
        })}
      </div>
    </ThemedSkeleton>
  );
}
