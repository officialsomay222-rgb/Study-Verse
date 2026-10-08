import React from 'react';
import { AppSkeletonLoader } from './AppSkeletonLoader';

interface YouTubeSkeletonLoaderProps {
  isDark: boolean;
  type?: 'home' | 'owner' | 'profile' | 'video-feed';
}

/**
 * Re-exporting clean AppSkeletonLoader without any fake YouTube video player placeholders.
 */
export const YouTubeSkeletonLoader: React.FC<YouTubeSkeletonLoaderProps> = ({
  isDark,
  type = 'home',
}) => {
  const mappedType = type === 'video-feed' ? 'home' : type;
  return <AppSkeletonLoader isDark={isDark} type={mappedType} />;
};
