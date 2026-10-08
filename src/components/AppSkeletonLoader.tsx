import React from 'react';

interface SkeletonLoaderProps {
  isDark: boolean;
  type?: 'home' | 'owner' | 'profile';
}

export const AppSkeletonLoader: React.FC<SkeletonLoaderProps> = ({
  isDark,
  type = 'home',
}) => {
  return (
    <div className="px-5 mt-3 space-y-6 pb-36 animate-in fade-in duration-200 relative z-10 select-none">
      {/* HOME TAB SKELETON */}
      {type === 'home' && (
        <>
          {/* Welcome Quote Card Skeleton */}
          <div
            className={`rounded-[2rem] p-6 relative overflow-hidden border ${
              isDark
                ? 'bg-[#0D1324]/70 border-white/10 shadow-[0_16px_40px_rgba(0,0,0,0.4)]'
                : 'bg-white/80 border-white/80 shadow-[0_16px_36px_rgba(99,102,241,0.08)]'
            }`}
          >
            {/* Shimmering Badge */}
            <div className="w-28 h-6 rounded-full bg-neutral-300/60 dark:bg-neutral-700/60 animate-yt-shimmer mb-4" />

            {/* Shimmering Quote Lines */}
            <div className="space-y-2.5 my-3">
              <div className="w-full h-4 rounded-full bg-neutral-300/70 dark:bg-neutral-700/70 animate-yt-shimmer" />
              <div className="w-5/6 h-4 rounded-full bg-neutral-300/60 dark:bg-neutral-700/60 animate-yt-shimmer" />
              <div className="w-2/3 h-4 rounded-full bg-neutral-300/50 dark:bg-neutral-700/50 animate-yt-shimmer" />
            </div>

            {/* Shimmering Author */}
            <div className="flex justify-end mt-4">
              <div className="w-24 h-3.5 rounded-full bg-neutral-300/70 dark:bg-neutral-700/70 animate-yt-shimmer" />
            </div>
          </div>

          {/* Modules Section Header */}
          <div>
            <div className="flex items-center justify-between mb-4 px-1">
              <div className="w-24 h-4 rounded-full bg-neutral-300/70 dark:bg-neutral-700/70 animate-yt-shimmer" />
              <div className="w-20 h-5 rounded-full bg-neutral-200/80 dark:bg-neutral-800/80 animate-yt-shimmer" />
            </div>

            {/* Modules Grid Skeletons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className={`p-5 rounded-[1.75rem] border relative overflow-hidden flex flex-col justify-between ${
                    isDark
                      ? 'bg-[#0D1324]/60 border-white/10 shadow-[0_12px_28px_rgba(0,0,0,0.3)]'
                      : 'bg-white/75 border-white/70 shadow-[0_12px_28px_rgba(0,0,0,0.05)]'
                  }`}
                >
                  {/* Top Row: Module Icon and Category Badge */}
                  <div className="flex items-start justify-between mb-4">
                    <div className="w-12 h-12 rounded-2xl bg-neutral-300/70 dark:bg-neutral-700/70 animate-yt-shimmer" />
                    <div className="w-16 h-5 rounded-full bg-neutral-200/80 dark:bg-neutral-800/80 animate-yt-shimmer" />
                  </div>

                  {/* Title & Description Lines */}
                  <div className="space-y-2 mb-4">
                    <div className="w-3/4 h-4.5 rounded-full bg-neutral-300/80 dark:bg-neutral-700/80 animate-yt-shimmer" />
                    <div className="w-full h-3 rounded-full bg-neutral-200/70 dark:bg-neutral-800/70 animate-yt-shimmer" />
                    <div className="w-4/5 h-3 rounded-full bg-neutral-200/60 dark:bg-neutral-800/60 animate-yt-shimmer" />
                  </div>

                  {/* Bottom Action Button Skeleton */}
                  <div className="w-full h-10 rounded-xl bg-neutral-300/60 dark:bg-neutral-700/60 animate-yt-shimmer" />
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {/* OWNER TAB SKELETON */}
      {type === 'owner' && (
        <div className="space-y-6">
          {/* Centered Avatar Hero Skeleton */}
          <div className="flex flex-col items-center justify-center pt-6 pb-4 text-center">
            {/* Avatar Circle */}
            <div className="w-32 h-32 rounded-full bg-neutral-300/70 dark:bg-neutral-700/70 animate-yt-shimmer mb-6 shadow-xl border-4 border-white/20" />
            {/* Name */}
            <div className="w-44 h-7 rounded-full bg-neutral-300/80 dark:bg-neutral-700/80 animate-yt-shimmer mb-3" />
            {/* Title Badge */}
            <div className="w-28 h-5 rounded-full bg-neutral-200/80 dark:bg-neutral-800/80 animate-yt-shimmer mb-4" />
            {/* Bio text lines */}
            <div className="w-64 max-w-full space-y-2 mx-auto">
              <div className="w-full h-3 rounded-full bg-neutral-200/70 dark:bg-neutral-800/70 animate-yt-shimmer" />
              <div className="w-4/5 h-3 rounded-full bg-neutral-200/60 dark:bg-neutral-800/60 animate-yt-shimmer mx-auto" />
            </div>
          </div>

          {/* About Platform Card Skeleton */}
          <div
            className={`p-6 rounded-[2rem] border relative overflow-hidden ${
              isDark
                ? 'bg-[#0D1324]/70 border-white/10 shadow-[0_16px_40px_rgba(0,0,0,0.4)]'
                : 'bg-white/80 border-white/80 shadow-[0_16px_36px_rgba(99,102,241,0.08)]'
            }`}
          >
            <div className="w-36 h-5 rounded-full bg-neutral-300/80 dark:bg-neutral-700/80 animate-yt-shimmer mb-4" />
            <div className="space-y-2.5 mb-6">
              <div className="w-full h-3.5 rounded-full bg-neutral-200/70 dark:bg-neutral-800/70 animate-yt-shimmer" />
              <div className="w-5/6 h-3.5 rounded-full bg-neutral-200/60 dark:bg-neutral-800/60 animate-yt-shimmer" />
            </div>
            <div className="w-full h-11 rounded-xl bg-neutral-300/60 dark:bg-neutral-700/60 animate-yt-shimmer" />
          </div>
        </div>
      )}

      {/* PROFILE TAB SKELETON */}
      {type === 'profile' && (
        <div className="space-y-6">
          {/* User Profile Card Skeleton */}
          <div
            className={`p-6 rounded-[2rem] border relative overflow-hidden flex items-center gap-4 ${
              isDark
                ? 'bg-[#0D1324]/70 border-white/10 shadow-[0_16px_40px_rgba(0,0,0,0.4)]'
                : 'bg-white/80 border-white/80 shadow-[0_16px_36px_rgba(99,102,241,0.08)]'
            }`}
          >
            <div className="w-16 h-16 rounded-full bg-neutral-300/70 dark:bg-neutral-700/70 animate-yt-shimmer shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="w-32 h-5 rounded-full bg-neutral-300/80 dark:bg-neutral-700/80 animate-yt-shimmer" />
              <div className="w-20 h-4 rounded-full bg-neutral-200/70 dark:bg-neutral-800/70 animate-yt-shimmer" />
            </div>
          </div>

          {/* Theme Selector Skeleton */}
          <div
            className={`p-6 rounded-[2rem] border relative overflow-hidden ${
              isDark
                ? 'bg-[#0D1324]/70 border-white/10'
                : 'bg-white/80 border-white/80'
            }`}
          >
            <div className="w-28 h-4 rounded-full bg-neutral-300/80 dark:bg-neutral-700/80 animate-yt-shimmer mb-4" />
            <div className="grid grid-cols-3 gap-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div
                  key={i}
                  className="h-16 rounded-2xl bg-neutral-200/80 dark:bg-neutral-800/80 animate-yt-shimmer"
                />
              ))}
            </div>
          </div>

          {/* Account Settings Skeletons */}
          <div
            className={`rounded-[2rem] border divide-y overflow-hidden ${
              isDark
                ? 'bg-[#0D1324]/70 border-white/10 divide-white/5'
                : 'bg-white/80 border-white/80 divide-gray-100'
            }`}
          >
            {[1, 2, 3].map((i) => (
              <div key={i} className="p-4.5 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-neutral-300/70 dark:bg-neutral-700/70 animate-yt-shimmer" />
                  <div className="w-36 h-4 rounded-full bg-neutral-200/80 dark:bg-neutral-800/80 animate-yt-shimmer" />
                </div>
                <div className="w-4 h-4 rounded-full bg-neutral-200/60 dark:bg-neutral-800/60 animate-yt-shimmer" />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
