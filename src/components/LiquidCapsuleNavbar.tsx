import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Home, User as UserIcon } from 'lucide-react';
import { OwnerConfig, ThemeId } from '../types';
import { ImageWithFallback } from './ImageWithFallback';

interface LiquidCapsuleNavbarProps {
  activeTab: 'home' | 'owner' | 'profile';
  setActiveTab: (tab: 'home' | 'owner' | 'profile') => void;
  ownerConfig: OwnerConfig;
  isDark: boolean;
  themeId: ThemeId;
  isHidden?: boolean;
}

const TABS: Array<'home' | 'owner' | 'profile'> = ['home', 'owner', 'profile'];

export const LiquidCapsuleNavbar: React.FC<LiquidCapsuleNavbarProps> = ({
  activeTab,
  setActiveTab,
  ownerConfig,
  isDark,
  themeId,
  isHidden = false,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragProgress, setDragProgress] = useState<number>(() => {
    return activeTab === 'home' ? 0 : activeTab === 'owner' ? 0.5 : 1;
  });
  const [dragVelocity, setDragVelocity] = useState<number>(0);
  const lastXRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const rafIdRef = useRef<number | null>(null);

  const activeIndex = activeTab === 'home' ? 0 : activeTab === 'owner' ? 1 : 2;

  // Sync dragProgress with activeTab when not actively dragging
  useEffect(() => {
    if (!isDragging) {
      setDragProgress(activeIndex === 0 ? 0 : activeIndex === 1 ? 0.5 : 1);
    }
  }, [activeTab, activeIndex, isDragging]);

  const triggerHaptic = useCallback(() => {
    try {
      if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
        navigator.vibrate(8);
      }
    } catch {
      // Ignore vibration error if not supported
    }
  }, []);

  const calculateTabFromX = useCallback((clientX: number) => {
    if (!trackRef.current) return { rawProgress: 0, clampedProgress: 0, index: 0 };
    const rect = trackRef.current.getBoundingClientRect();
    const availableWidth = rect.width;
    if (availableWidth <= 0) return { rawProgress: 0, clampedProgress: 0, index: 0 };

    const rawX = clientX - rect.left;
    const rawProgress = rawX / availableWidth;

    // Rubber-band resistance on overscroll boundaries
    let clampedProgress: number;
    if (rawProgress < 0) {
      clampedProgress = rawProgress * 0.25;
    } else if (rawProgress > 1) {
      clampedProgress = 1 + (rawProgress - 1) * 0.25;
    } else {
      clampedProgress = rawProgress;
    }

    let index = 0;
    if (rawProgress < 0.33) index = 0;
    else if (rawProgress < 0.67) index = 1;
    else index = 2;

    return { rawProgress, clampedProgress, index };
  }, []);

  // Hardware-accelerated Pointer / Touch handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    setIsDragging(true);
    lastXRef.current = e.clientX;
    lastTimeRef.current = performance.now();
    setDragVelocity(0);

    const { clampedProgress } = calculateTabFromX(e.clientX);
    setDragProgress(clampedProgress);
    triggerHaptic();

    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const clientX = e.clientX;

    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
    }

    rafIdRef.current = requestAnimationFrame(() => {
      const now = performance.now();
      const dt = Math.max(1, now - lastTimeRef.current);
      const dx = clientX - lastXRef.current;
      const velocity = dx / dt;
      lastXRef.current = clientX;
      lastTimeRef.current = now;
      setDragVelocity(velocity);

      const { clampedProgress, index } = calculateTabFromX(clientX);
      setDragProgress(clampedProgress);

      if (index !== activeIndex && Math.abs(clampedProgress - (index * 0.5)) < 0.08) {
        triggerHaptic();
      }
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
    }
    setIsDragging(false);
    setDragVelocity(0);

    const { index } = calculateTabFromX(e.clientX);
    const targetTab = TABS[index];
    setActiveTab(targetTab);
    setDragProgress(index === 0 ? 0 : index === 1 ? 0.5 : 1);
    triggerHaptic();

    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePointerCancel = () => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
    }
    setIsDragging(false);
    setDragVelocity(0);
    setDragProgress(activeIndex === 0 ? 0 : activeIndex === 1 ? 0.5 : 1);
  };

  const handleTabClick = (tab: 'home' | 'owner' | 'profile', index: number) => {
    if (isDragging) return;
    setActiveTab(tab);
    setDragProgress(index === 0 ? 0 : index === 1 ? 0.5 : 1);
    triggerHaptic();
  };

  // Fluid dynamics: realistic liquid mercury / viscous glass stretch
  const absVel = Math.min(Math.abs(dragVelocity), 1.5);
  const bubbleScaleX = isDragging ? 1.08 + absVel * 0.12 : 1;
  const bubbleScaleY = isDragging ? 0.95 - absVel * 0.05 : 1;

  // Active translation:
  // Since bubble width is 1 tab (33.3333% of track), shifting by 100% of bubble width moves 1 full tab.
  // Tab 0 = 0%, Tab 1 = 100%, Tab 2 = 200%.
  // dragProgress is 0 -> 0.5 -> 1.0, so translateX = dragProgress * 200%.
  const translateXPercent = dragProgress * 200;

  // Theme-aware liquid glass glow
  const getThemeAccentGlow = () => {
    switch (themeId) {
      case 'cyber-neon':
        return 'from-emerald-500/30 via-teal-400/20 to-emerald-500/30 text-emerald-400';
      case 'sunset-rose':
        return 'from-rose-500/30 via-amber-400/20 to-rose-500/30 text-rose-400';
      case 'midnight-oled':
        return 'from-cyan-400/25 via-blue-500/20 to-cyan-400/25 text-cyan-400';
      case 'cosmic-purple':
        return 'from-purple-500/30 via-violet-400/20 to-purple-500/30 text-purple-400';
      case 'liquid-light':
        return 'from-sky-400/25 via-indigo-400/20 to-sky-400/25 text-indigo-600';
      default:
        return 'from-indigo-500/30 via-purple-400/20 to-indigo-500/30 text-indigo-400';
    }
  };

  return (
    <nav
      aria-label="Bottom Navigation"
      className={`fixed left-1/2 -translate-x-1/2 w-[90%] sm:w-[350px] max-w-[360px] z-40 transition-transform duration-300 select-none ${
        isHidden ? 'translate-y-32 opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
      }`}
      style={{
        bottom: 'calc(env(safe-area-inset-bottom, 12px) + 12px)',
      }}
    >
      {/* Outer Floating Liquid Glass Capsule Shell */}
      <div className="relative rounded-full p-[1px] group shadow-[0_20px_50px_rgba(0,0,0,0.55),0_8px_20px_rgba(0,0,0,0.35)]">
        
        {/* Subtle Optical Prismatic Rainbow Refraction Rim */}
        <div
          className="absolute -inset-[0.5px] rounded-full bg-gradient-to-r from-cyan-400/35 via-indigo-400/25 via-fuchsia-400/30 via-amber-300/25 to-cyan-400/35 opacity-40 blur-[1px] pointer-events-none"
          aria-hidden="true"
        />

        {/* Crystalline Glass Perimeter Border */}
        <div
          className={`absolute inset-0 rounded-full pointer-events-none ${
            isDark
              ? 'border border-white/[0.18]'
              : 'border border-white/80'
          }`}
          aria-hidden="true"
        />

        {/* Liquid Glass Capsule Main Body */}
        <div
          ref={trackRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          className={`relative h-[62px] rounded-full px-2 py-1.5 flex items-center touch-none cursor-grab active:cursor-grabbing backdrop-blur-2xl liquid-glass-dock ${
            isDark
              ? 'bg-[#0E1322]/75 shadow-[inset_0_1px_1.5px_rgba(255,255,255,0.28),inset_0_-1px_1.5px_rgba(0,0,0,0.4)]'
              : 'bg-white/80 shadow-[inset_0_1.5px_2px_rgba(255,255,255,0.95),inset_0_-1px_2px_rgba(99,102,241,0.08)]'
          }`}
        >
          {/* Top Edge Specular Glint Crescent */}
          <div 
            className="absolute top-0 inset-x-8 h-[1px] bg-gradient-to-r from-transparent via-white/70 to-transparent pointer-events-none" 
            aria-hidden="true"
          />

          {/* INNER TRACK CONTAINING THE SLIDING LIQUID BUBBLE */}
          <div className="relative w-full h-full flex items-center">
            
            {/* REALISTIC SLIDING LIQUID GLASS BUBBLE (MATCHES MUZO SCREENSHOT) */}
            <div
              className={`absolute top-0 bottom-0 pointer-events-none z-10 ${
                isDragging
                  ? 'transition-none will-change-transform'
                  : 'transition-transform duration-350 cubic-bezier(0.34, 1.35, 0.64, 1)'
              }`}
              style={{
                width: '33.3333%',
                transform: `translate3d(${translateXPercent}%, 0, 0) scale(${bubbleScaleX}, ${bubbleScaleY})`,
                transformOrigin: 'center center',
              }}
            >
              {/* Droplet Glass Body */}
              <div
                className={`w-full h-full rounded-full relative overflow-hidden backdrop-blur-xl transition-all duration-300 ${
                  isDark
                    ? 'bg-gradient-to-b from-white/[0.22] via-white/[0.12] to-white/[0.06] border border-white/35 shadow-[0_8px_24px_rgba(0,0,0,0.4),0_2px_6px_rgba(0,0,0,0.25),inset_0_1.5px_2px_rgba(255,255,255,0.65),inset_0_-1px_2px_rgba(0,0,0,0.35)]'
                    : 'bg-gradient-to-b from-white via-white/95 to-white/80 border border-white shadow-[0_8px_20px_rgba(99,102,241,0.18),0_2px_6px_rgba(99,102,241,0.1),inset_0_1.5px_2px_rgba(255,255,255,1),inset_0_-1px_2px_rgba(99,102,241,0.1)]'
                }`}
              >
                {/* Internal Refraction Prism Dispersion Sheen */}
                <div
                  className={`absolute inset-0 bg-gradient-to-tr from-cyan-400/15 via-fuchsia-400/10 to-amber-300/15 transition-opacity duration-200 pointer-events-none ${
                    isDragging ? 'opacity-80' : 'opacity-35'
                  }`}
                  aria-hidden="true"
                />

                {/* Top Specular Curved Highlight */}
                <div 
                  className="absolute top-[1.5px] inset-x-3 h-[1.5px] rounded-full bg-gradient-to-r from-transparent via-white/95 to-transparent pointer-events-none" 
                  aria-hidden="true"
                />

                {/* Bottom Caustic Light Lens */}
                <div 
                  className="absolute bottom-[2px] inset-x-4 h-[1px] rounded-full bg-gradient-to-r from-transparent via-white/40 to-transparent pointer-events-none" 
                  aria-hidden="true"
                />

                {/* Ambient Liquid Glow Aura */}
                <div
                  className={`absolute -bottom-1 inset-x-2 h-3 blur-[5px] rounded-full bg-gradient-to-r pointer-events-none opacity-60 ${getThemeAccentGlow()}`}
                  aria-hidden="true"
                />
              </div>
            </div>

            {/* TAB 1: HOME */}
            <button
              type="button"
              onClick={() => handleTabClick('home', 0)}
              className="flex-1 relative z-20 h-full flex flex-col items-center justify-center rounded-full transition-all duration-200 outline-none active:scale-95 group"
              aria-label="Home Tab"
            >
              <div className="relative flex items-center justify-center">
                <Home
                  size={20}
                  strokeWidth={activeTab === 'home' ? 2.5 : 2}
                  className={`transition-all duration-300 ${
                    activeTab === 'home'
                      ? isDark
                        ? 'text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.7)]'
                        : 'text-indigo-600 drop-shadow-[0_2px_8px_rgba(99,102,241,0.5)]'
                      : isDark
                      ? 'text-gray-400 group-hover:text-gray-200'
                      : 'text-gray-500 group-hover:text-gray-800'
                  }`}
                />
              </div>
              <span
                className={`text-[9.5px] font-extrabold tracking-wider mt-0.5 transition-all duration-300 ${
                  activeTab === 'home'
                    ? isDark
                      ? 'text-white drop-shadow-sm'
                      : 'text-indigo-700 font-black'
                    : isDark
                    ? 'text-gray-400 group-hover:text-gray-300'
                    : 'text-gray-500 group-hover:text-gray-800'
                }`}
              >
                HOME
              </span>
            </button>

            {/* TAB 2: OWNER */}
            <button
              type="button"
              onClick={() => handleTabClick('owner', 1)}
              className="flex-1 relative z-20 h-full flex flex-col items-center justify-center rounded-full transition-all duration-200 outline-none active:scale-95 group"
              aria-label="Owner Tab"
            >
              <div className="relative flex items-center justify-center w-6 h-6 rounded-full">
                <ImageWithFallback
                  src={ownerConfig.avatarUrl}
                  alt={ownerConfig.name}
                  fallbackText={ownerConfig.name}
                  className={`w-full h-full rounded-full object-cover transition-all duration-300 ${
                    activeTab === 'owner'
                      ? 'border-2 border-white shadow-[0_0_10px_rgba(255,255,255,0.6)] scale-105'
                      : 'opacity-75 grayscale-[25%] group-hover:grayscale-0 group-hover:opacity-100 border border-white/20'
                  }`}
                  containerClassName="w-full h-full rounded-full"
                />
              </div>
              <span
                className={`text-[9.5px] font-extrabold tracking-wider mt-0.5 transition-all duration-300 ${
                  activeTab === 'owner'
                    ? isDark
                      ? 'text-white drop-shadow-sm'
                      : 'text-indigo-700 font-black'
                    : isDark
                    ? 'text-gray-400 group-hover:text-gray-300'
                    : 'text-gray-500 group-hover:text-gray-800'
                }`}
              >
                OWNER
              </span>
            </button>

            {/* TAB 3: PROFILE */}
            <button
              type="button"
              onClick={() => handleTabClick('profile', 2)}
              className="flex-1 relative z-20 h-full flex flex-col items-center justify-center rounded-full transition-all duration-200 outline-none active:scale-95 group"
              aria-label="Profile Tab"
            >
              <div className="relative flex items-center justify-center">
                <UserIcon
                  size={20}
                  strokeWidth={activeTab === 'profile' ? 2.5 : 2}
                  className={`transition-all duration-300 ${
                    activeTab === 'profile'
                      ? isDark
                        ? 'text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.7)]'
                        : 'text-indigo-600 drop-shadow-[0_2px_8px_rgba(99,102,241,0.5)]'
                      : isDark
                      ? 'text-gray-400 group-hover:text-gray-200'
                      : 'text-gray-500 group-hover:text-gray-800'
                  }`}
                />
              </div>
              <span
                className={`text-[9.5px] font-extrabold tracking-wider mt-0.5 transition-all duration-300 ${
                  activeTab === 'profile'
                    ? isDark
                      ? 'text-white drop-shadow-sm'
                      : 'text-indigo-700 font-black'
                    : isDark
                    ? 'text-gray-400 group-hover:text-gray-300'
                    : 'text-gray-500 group-hover:text-gray-800'
                }`}
              >
                PROFILE
              </span>
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
};
