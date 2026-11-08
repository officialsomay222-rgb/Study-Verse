import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { OwnerConfig, ThemeId, GlassSettings } from '../types';
import { LiquidNavbar, NimbusIcons, LiquidNavItem } from './liquid-glass-navbar';
import { ImageWithFallback } from './ImageWithFallback';

interface LiquidCapsuleNavbarProps {
  activeTab: 'home' | 'owner' | 'profile';
  setActiveTab: (tab: 'home' | 'owner' | 'profile') => void;
  ownerConfig: OwnerConfig;
  isDark: boolean;
  themeId: ThemeId;
  isHidden?: boolean;
  glassSettings?: GlassSettings;
  onPressChange?: (isPressed: boolean) => void;
}

const TABS: Array<'home' | 'owner' | 'profile'> = ['home', 'owner', 'profile'];

export const LiquidCapsuleNavbar: React.FC<LiquidCapsuleNavbarProps> = ({
  activeTab,
  setActiveTab,
  ownerConfig,
  isDark,
  isHidden = false,
  glassSettings,
  onPressChange,
}) => {
  // Determine if running inside the Android App (full screen) vs regular Web browser
  const [isAndroidApp] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const hasBridge = Boolean((window as any).AndroidApp);
      const isWv = typeof navigator !== 'undefined' && /;\s*wv\b/i.test(navigator.userAgent);
      const isStandalone =
        typeof window.matchMedia === 'function' &&
        (window.matchMedia('(display-mode: standalone)').matches ||
          window.matchMedia('(display-mode: fullscreen)').matches);
      const hasClass =
        typeof document !== 'undefined' && document.documentElement.classList.contains('android-app');
      return hasBridge || isWv || isStandalone || hasClass;
    }
    return false;
  });

  // Dynamic measurement of system safe-area-inset-bottom
  const [safeAreaBottom, setSafeAreaBottom] = useState<number>(0);

  useEffect(() => {
    const measureInset = () => {
      if (typeof window === 'undefined' || typeof document === 'undefined') return;
      const testEl = document.createElement('div');
      testEl.style.cssText =
        'position:fixed;bottom:0;left:0;height:env(safe-area-inset-bottom, 0px);visibility:hidden;pointer-events:none;z-index:-999;';
      document.documentElement.appendChild(testEl);
      const measured =
        testEl.offsetHeight || parseFloat(window.getComputedStyle(testEl).height) || 0;
      document.documentElement.removeChild(testEl);
      setSafeAreaBottom(measured);
    };

    measureInset();
    window.addEventListener('resize', measureInset, { passive: true });
    window.addEventListener('orientationchange', measureInset, { passive: true });
    return () => {
      window.removeEventListener('resize', measureInset);
      window.removeEventListener('orientationchange', measureInset);
    };
  }, []);

  // Compute exact bottom positioning based on Web vs Android Island Swipe vs 3-Button Nav
  const getBottomOffset = useCallback(() => {
    if (!isAndroidApp) {
      return 'calc(env(safe-area-inset-bottom, 0px) + 10px)';
    }

    const mode = glassSettings?.navBarMode || 'auto';

    if (mode === 'island-swipe') {
      return 'calc(max(env(safe-area-inset-bottom, 0px), 14px) + 6px)';
    }

    if (mode === 'three-button') {
      return 'calc(max(env(safe-area-inset-bottom, 0px), 48px) + 8px)';
    }

    if (safeAreaBottom >= 36) {
      return 'calc(env(safe-area-inset-bottom, 48px) + 8px)';
    }

    if (typeof window !== 'undefined') {
      const availDiff = window.screen.height - window.screen.availHeight;
      if (availDiff >= 40 && availDiff <= 72) {
        return 'calc(max(env(safe-area-inset-bottom, 0px), 48px) + 8px)';
      }
    }

    return 'calc(max(env(safe-area-inset-bottom, 0px), 14px) + 6px)';
  }, [isAndroidApp, glassSettings?.navBarMode, safeAreaBottom]);

  const activeIndex = activeTab === 'home' ? 0 : activeTab === 'owner' ? 1 : 2;

  const navItems: LiquidNavItem[] = useMemo(
    () => [
      {
        label: 'Home',
        icon: NimbusIcons.home,
        fx: 'glow',
      },
      {
        label: 'Owner',
        icon: ownerConfig.avatarUrl ? (
          <span className="nv-avatar inline-flex w-[19px] h-[19px] rounded-full overflow-hidden border border-current/35 shadow-xs">
            <ImageWithFallback
              src={ownerConfig.avatarUrl}
              alt={ownerConfig.name}
              fallbackText={ownerConfig.name}
              className="w-full h-full rounded-full object-cover"
              containerClassName="w-full h-full rounded-full"
            />
          </span>
        ) : (
          NimbusIcons.globe
        ),
        fx: 'drop',
      },
      {
        label: 'Profile',
        icon: NimbusIcons.user,
        fx: 'wave',
      },
    ],
    [ownerConfig.avatarUrl, ownerConfig.name]
  );

  return (
    <div
      className={`fixed left-1/2 -translate-x-1/2 z-40 select-none liquid-gpu-layer flex items-center justify-center ${
        isHidden ? 'translate-y-32 opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
      }`}
      style={{
        bottom: getBottomOffset(),
        transition: 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 280ms ease',
      }}
    >
      <LiquidNavbar
        tone={isDark ? 'dark' : 'light'}
        active={activeIndex}
        compact={false}
        sound={true}
        lowEndMode={Boolean(glassSettings?.lowEndPerformanceMode)}
        onPressChange={onPressChange}
        onChange={idx => {
          const nextTab = TABS[idx];
          if (nextTab) {
            setActiveTab(nextTab);
            if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
              try {
                navigator.vibrate(5);
              } catch {
                // ignore
              }
            }
          }
        }}
        items={navItems}
      />
    </div>
  );
};
