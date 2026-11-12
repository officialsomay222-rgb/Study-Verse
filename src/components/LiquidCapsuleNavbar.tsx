import React, { useMemo } from 'react';
import { OwnerConfig, ThemeId, GlassSettings } from '../types';
import { LiquidNavbar, NimbusIcons, LiquidNavItem } from './liquid-glass-navbar';
import { ImageWithFallback } from './ImageWithFallback';
import { useSafeAreaOffsets } from '../utils/safeArea';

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
  const { bottomSafeOffset } = useSafeAreaOffsets(glassSettings?.navBarMode || 'auto');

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
        bottom: bottomSafeOffset,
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
