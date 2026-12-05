import Skeleton, { SkeletonTheme } from 'react-loading-skeleton';
import { useUiStore } from '../../store/uiStore.js';
import 'react-loading-skeleton/dist/skeleton.css';

export function ThemedSkeleton({ children }) {
  const isDark = useUiStore((state) => state.resolvedTheme === 'dark');
  return (
    <SkeletonTheme
      baseColor={isDark ? '#192438' : '#e8edf5'}
      highlightColor={isDark ? '#26354f' : '#f7f9fc'}
      borderRadius="8px"
      duration={1.4}
    >
      {children}
    </SkeletonTheme>
  );
}

export { Skeleton };
