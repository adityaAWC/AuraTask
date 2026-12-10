import { useEffect, useState } from 'react';
import { Platform, useWindowDimensions } from 'react-native';

import { Spacing } from '@/constants/theme';

export function useResponsive() {
  const windowDims = useWindowDimensions();
  const [webDims, setWebDims] = useState<{ width: number; height: number } | null>(
    Platform.OS === 'web' && typeof window !== 'undefined'
      ? { width: window.innerWidth, height: window.innerHeight }
      : null
  );

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const handleResize = () => {
      setWebDims({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    window.visualViewport?.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('resize', handleResize);
    };
  }, []);

  const width = webDims?.width ?? windowDims.width;
  const height = webDims?.height ?? windowDims.height;

  const isVerySmall = width < 360;
  const isCompact = width < 380;
  const isTablet = width >= 768;
  const isDesktop = width >= 1024;
  const isShortScreen = height < 680;

  const horizontalPadding = isCompact
    ? Spacing.base
    : isTablet
      ? Spacing.xxl
      : Spacing.xl;

  const contentMaxWidth = isDesktop ? 960 : isTablet ? 760 : 600;
  const authFormMaxWidth = isTablet ? 460 : 520;
  const columns = isTablet ? 2 : 1;

  return {
    width,
    height,
    isVerySmall,
    isCompact,
    isTablet,
    isDesktop,
    isShortScreen,
    horizontalPadding,
    contentMaxWidth,
    authFormMaxWidth,
    columns,
  };
}
