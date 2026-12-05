import { useTranslation } from 'react-i18next';
import { Skeleton, ThemedSkeleton } from './SkeletonThemeProvider.jsx';
import './skeleton.css';

export default function ProfileSkeleton() {
  const { t } = useTranslation();
  return (
    <ThemedSkeleton>
      <section className="cnx-loading-profile" aria-busy="true" aria-label={t('Đang tải hồ sơ')}>
        <Skeleton circle width={104} height={104} />
        <div className="cnx-loading-profile-fields">
          <Skeleton width={140} height={14} />
          <Skeleton height={42} />
          <Skeleton width={90} height={14} />
          <Skeleton height={42} />
          <Skeleton width={110} height={40} />
        </div>
      </section>
    </ThemedSkeleton>
  );
}
