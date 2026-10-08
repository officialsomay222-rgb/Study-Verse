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
  
  // State for press/hold stretch & drag
  const [isPressed, setIsPressed] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Position: 0 (home), 0.5 (owner), 1.0 (profile)
  const activeIndex = activeTab === 'home' ? 0 : activeTab === 'owner' ? 1 : 2;
  const [dragProgress, setDragProgress] = useState<number>(() => {
    return activeTab === 'home' ? 0 : activeTab === 'owner' ? 0.5 : 1;
  });

  // Stretch deformation values
  // stretchScaleX: stretches outwards horizontally when held/dragged
  // stretchScaleY: subtle squash in height to conserve visual volume
  // tiltSkew: dynamic angle tilt when swiftly moving left/right
  const [stretchScaleX, setStretchScaleX] = useState<number>(1);
  const [stretchScaleY, setStretchScaleY] = useState<number>(1);
  const [tiltSkew, setTiltSkew] = useState<number>(0);

  const startXRef = useRef<number>(0);
  const startProgressRef = useRef<number>(0);
  const lastXRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const velocityRef = useRef<number>(0);
  const holdTimerRef = useRef<NodeJS.Timeout | null>(null);
  const rafIdRef = useRef<number | null>(null);

  // Sync dragProgress with activeTab when not interacting
  useEffect(() => {
    if (!isPressed && !isDragging) {
      setDragProgress(activeIndex === 0 ? 0 : activeIndex === 1 ? 0.5 : 1);
      setStretchScaleX(1);
      setStretchScaleY(1);
      setTiltSkew(0);
    }
  }, [activeTab, activeIndex, isPressed, isDragging]);

  const triggerHaptic = useCallback((strength: 'soft' | 'medium' | 'stretch' = 'soft') => {
    try {
      if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
        if (strength === 'stretch') {
          navigator.vibrate([8, 12, 8]);
        } else if (strength === 'medium') {
          navigator.vibrate(10);
        } else {
          navigator.vibrate(5);
        }
      }
    } catch {
      // Ignore vibration error if not supported
    }
  }, []);

  const calculateProgressFromX = useCallback((clientX: number) => {
    if (!trackRef.current) return { rawProgress: 0, clampedProgress: 0, index: 0 };
    const rect = trackRef.current.getBoundingClientRect();
    const availableWidth = rect.width;
    if (availableWidth <= 0) return { rawProgress: 0, clampedProgress: 0, index: 0 };

    // Distance relative to track width
    const rawX = clientX - rect.left;
    // Map to progress (0 at left third center, 0.5 at middle third center, 1 at right third center)
    // Left center is at 1/6 width, right center is at 5/6 width (span is 2/3 width)
    const normalized = (rawX - (availableWidth / 6)) / (availableWidth * (2 / 3));
    const rawProgress = Math.min(Math.max(normalized, -0.05), 1.05);

    let clampedProgress: number;
    if (rawProgress < 0) {
      clampedProgress = rawProgress * 0.15; // tight rubber-band resistance
    } else if (rawProgress > 1) {
      clampedProgress = 1 + (rawProgress - 1) * 0.15;
    } else {
      clampedProgress = rawProgress;
    }

    let index = 0;
    if (clampedProgress < 0.28) index = 0;
    else if (clampedProgress < 0.72) index = 1;
    else index = 2;

    return { rawProgress, clampedProgress, index };
  }, []);

  // Pointer Down (Touch or Mouse hold)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    
    setIsPressed(true);
    startXRef.current = e.clientX;
    lastXRef.current = e.clientX;
    lastTimeRef.current = performance.now();
    velocityRef.current = 0;

    const { clampedProgress } = calculateProgressFromX(e.clientX);
    startProgressRef.current = clampedProgress;

    // Immediately trigger fluid press stretch (extends outward from both top and bottom side, wide and full)
    setStretchScaleX(1.28);
    setStretchScaleY(1.54);
    setDragProgress(clampedProgress);
    triggerHaptic('soft');

    // Deep hold stretch after 100ms if sustained (bulges prominently outside top and bottom borders, never narrow)
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    holdTimerRef.current = setTimeout(() => {
      setStretchScaleX(1.34);
      setStretchScaleY(1.64);
      triggerHaptic('stretch');
    }, 100);

    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  // Pointer Move (Fluid dragging & velocity-based elongation)
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPressed) return;

    const clientX = e.clientX;
    const distFromStart = Math.abs(clientX - startXRef.current);
    
    if (distFromStart > 4 && !isDragging) {
      setIsDragging(true);
    }

    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
    }

    rafIdRef.current = requestAnimationFrame(() => {
      const now = performance.now();
      const dt = Math.max(1, now - lastTimeRef.current);
      const dx = clientX - lastXRef.current;
      const instantaneousVelocity = dx / dt; // px per ms
      lastXRef.current = clientX;
      lastTimeRef.current = now;
      velocityRef.current = instantaneousVelocity;

      const { clampedProgress, index } = calculateProgressFromX(clientX);
      setDragProgress(clampedProgress);

      // Liquid Viscosity stretch physics:
      // Bubble extends outward from top and bottom side and does NOT narrow while held/dragged
      const absSpeed = Math.min(Math.abs(instantaneousVelocity), 1.8);
      // Horizontal elongation: wide and never narrow (base 1.28 up to 1.45 based on velocity)
      const dynamicStretchX = 1.28 + absSpeed * 0.10;
      // Vertical thickness: visibly out of top and bottom side (1.54 to 1.66), never narrow!
      const dynamicStretchY = 1.54 + Math.min(0.12, absSpeed * 0.05);
      // Dynamic tilt skew in direction of drag
      const dynamicTilt = Math.max(-5.5, Math.min(5.5, instantaneousVelocity * 2.8));

      setStretchScaleX(dynamicStretchX);
      setStretchScaleY(dynamicStretchY);
      setTiltSkew(dynamicTilt);

      // Light haptic snap as bubble passes tab milestones
      if (index !== activeIndex && Math.abs(clampedProgress - (index * 0.5)) < 0.05) {
        triggerHaptic('medium');
      }
    });
  };

  // Pointer Up / Release (Liquid spring snap-back to target tab)
  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current);

    setIsPressed(false);
    setIsDragging(false);

    const { index } = calculateProgressFromX(e.clientX);
    const targetTab = TABS[index];
    
    setActiveTab(targetTab);
    setDragProgress(index === 0 ? 0 : index === 1 ? 0.5 : 1);
    
    // Elastic bounce back to default
    setStretchScaleX(1);
    setStretchScaleY(1);
    setTiltSkew(0);
    triggerHaptic('medium');

    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePointerCancel = () => {
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current);
    setIsPressed(false);
    setIsDragging(false);
    setDragProgress(activeIndex === 0 ? 0 : activeIndex === 1 ? 0.5 : 1);
    setStretchScaleX(1);
    setStretchScaleY(1);
    setTiltSkew(0);
  };

  // Direct Tab Click
  const handleTabClick = (tab: 'home' | 'owner' | 'profile', index: number) => {
    if (isDragging) return;
    setActiveTab(tab);
    setDragProgress(index === 0 ? 0 : index === 1 ? 0.5 : 1);
    // Micro stretch pulse on click without narrowing
    setStretchScaleX(1.20);
    setStretchScaleY(1.36);
    setTimeout(() => {
      setStretchScaleX(1);
      setStretchScaleY(1);
    }, 220);
    triggerHaptic('soft');
  };

  // Bubble position: 0 (tab 0), 100% (tab 1), 200% (tab 2)
  // dragProgress moves from 0 to 1, representing 0% to 200% translation of 1 tab width
  const translateXPercent = dragProgress * 200;

  // Theme-aware liquid glass glow
  const getThemeAccentGlow = () => {
    switch (themeId) {
      case 'cyber-neon':
        return 'from-emerald-500/35 via-teal-400/20 to-emerald-500/35 text-emerald-400';
      case 'sunset-rose':
        return 'from-rose-500/35 via-amber-400/20 to-rose-500/35 text-rose-400';
      case 'midnight-oled':
        return 'from-cyan-400/30 via-blue-500/20 to-cyan-400/30 text-cyan-400';
      case 'cosmic-purple':
        return 'from-purple-500/35 via-violet-400/20 to-purple-500/35 text-purple-400';
      case 'liquid-light':
        return 'from-sky-400/30 via-indigo-400/20 to-sky-400/30 text-indigo-600';
      default:
        return 'from-indigo-500/35 via-purple-400/20 to-indigo-500/35 text-indigo-400';
    }
  };

  return (
    <nav
      aria-label="Bottom Navigation"
      className={`fixed left-1/2 -translate-x-1/2 w-[76%] sm:w-[272px] max-w-[280px] z-40 transition-transform duration-300 select-none ${
        isHidden ? 'translate-y-32 opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
      }`}
      style={{
        bottom: 'calc(env(safe-area-inset-bottom, 12px) + 12px)',
      }}
    >
      {/* Outer Floating Liquid Glass Capsule Shell */}
      <div className="relative rounded-full p-[1px] group shadow-[0_20px_50px_rgba(0,0,0,0.55),0_6px_20px_rgba(0,0,0,0.35)]">
        
        {/* Subtle Optical Prismatic Rainbow Refraction Rim */}
        <div
          className={`absolute -inset-[1px] rounded-full bg-gradient-to-r from-cyan-400/35 via-indigo-400/20 via-fuchsia-400/35 via-amber-300/25 to-cyan-400/35 blur-[2px] pointer-events-none transition-opacity duration-300 ${
            isPressed ? 'opacity-90 scale-y-105' : 'opacity-40'
          }`}
          aria-hidden="true"
        />

        {/* Crystalline Glass Perimeter Border */}
        <div
          className={`absolute inset-0 rounded-full pointer-events-none z-10 ${
            isDark
              ? 'border border-white/[0.22]'
              : 'border border-white/85'
          }`}
          aria-hidden="true"
        />

        {/* Liquid Glass Capsule Main Body Track - OVERFLOW VISIBLE ALLOWS BUBBLE TO EXPAND OUTSIDE THE MAIN BODY */}
        <div
          ref={trackRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          className={`relative h-[58px] rounded-full px-1 py-1 flex items-center touch-none cursor-grab active:cursor-grabbing backdrop-blur-2xl liquid-glass-dock overflow-visible ${
            isDark
              ? 'bg-[#0E1322]/85 shadow-[inset_0_1.5px_2px_rgba(255,255,255,0.32),inset_0_-1.5px_2px_rgba(0,0,0,0.45)]'
              : 'bg-white/85 shadow-[inset_0_1.5px_2px_rgba(255,255,255,0.95),inset_0_-1px_2px_rgba(99,102,241,0.1)]'
          }`}
        >
          {/* Top Edge Specular Glint Crescent along capsule roof */}
          <div 
            className="absolute top-0 inset-x-6 h-[1px] bg-gradient-to-r from-transparent via-white/80 to-transparent pointer-events-none z-10" 
            aria-hidden="true"
          />

          {/* INNER TRACK CONTAINING THE SLIDING & STRETCHING LIQUID BUBBLE */}
          <div className="relative w-full h-full flex items-center overflow-visible">
            
            {/* REALISTIC SLIDING & STRETCHING LIQUID GLASS BUBBLE (EXTENDS OUTSIDE MAIN BODY FROM TOP AND BOTTOM SIDES, NEVER NARROW) */}
            <div
              className="absolute inset-y-0.5 pointer-events-none z-20"
              style={{
                width: '33.3333%',
                transform: `translate3d(${translateXPercent}%, 0px, 0) scale(${stretchScaleX}, ${stretchScaleY}) skewX(${tiltSkew}deg)`,
                transformOrigin: 'center center',
                transition: isPressed
                  ? 'none'
                  : 'transform 440ms cubic-bezier(0.175, 1.32, 0.28, 1), opacity 240ms ease',
                willChange: 'transform',
              }}
            >
              {/* Outer Liquid Glass Refraction Halo (Spills generously outside top and bottom borders when held) */}
              <div
                className={`absolute -inset-2 rounded-full blur-[8px] pointer-events-none transition-opacity duration-300 ${
                  isPressed ? 'opacity-90 scale-110' : 'opacity-20 scale-95'
                } ${getThemeAccentGlow()}`}
                aria-hidden="true"
              />

              {/* Droplet Glass Body - Pill Shape with Multi-layer Specular Refraction */}
              <div
                className={`w-full h-full rounded-full relative overflow-hidden backdrop-blur-xl transition-all duration-200 ${
                  isDark
                    ? 'bg-gradient-to-b from-white/[0.38] via-white/[0.20] to-white/[0.08] border-[1.5px] border-white/60 shadow-[0_16px_36px_rgba(0,0,0,0.65),0_0_20px_rgba(99,102,241,0.3),inset_0_2px_4px_rgba(255,255,255,0.95),inset_0_-2px_4px_rgba(0,0,0,0.45)]'
                    : 'bg-gradient-to-b from-white via-white/95 to-white/90 border-[1.5px] border-white shadow-[0_16px_34px_rgba(99,102,241,0.32),0_0_18px_rgba(99,102,241,0.22),inset_0_2px_3px_rgba(255,255,255,1),inset_0_-1px_2px_rgba(99,102,241,0.18)]'
                }`}
              >
                {/* Internal Refraction Prism Dispersion Sheen (blooms realistically on hold/stretch) */}
                <div
                  className={`absolute inset-0 bg-gradient-to-tr from-cyan-400/35 via-fuchsia-400/25 to-amber-300/35 transition-opacity duration-200 pointer-events-none ${
                    isPressed ? 'opacity-95' : 'opacity-35'
                  }`}
                  aria-hidden="true"
                />

                {/* Top Specular Curved Highlight */}
                <div 
                  className={`absolute top-[2px] inset-x-3 h-[2.5px] rounded-full bg-gradient-to-r from-transparent via-white to-transparent pointer-events-none transition-all duration-200 ${
                    isPressed ? 'scale-x-115 opacity-100' : 'opacity-85'
                  }`} 
                  aria-hidden="true"
                />

                {/* Bottom Caustic Light Lens */}
                <div 
                  className="absolute bottom-[2px] inset-x-3.5 h-[2px] rounded-full bg-gradient-to-r from-transparent via-white/70 to-transparent pointer-events-none" 
                  aria-hidden="true"
                />

                {/* Ambient Liquid Glow Core */}
                <div
                  className={`absolute -bottom-1 inset-x-2 h-4 blur-[6px] rounded-full bg-gradient-to-r pointer-events-none transition-opacity duration-200 ${
                    isPressed ? 'opacity-95' : 'opacity-55'
                  } ${getThemeAccentGlow()}`}
                  aria-hidden="true"
                />
              </div>
            </div>

            {/* TAB 1: HOME */}
            <button
              type="button"
              onClick={() => handleTabClick('home', 0)}
              className="flex-1 relative z-30 h-full flex flex-col items-center justify-center rounded-full transition-all duration-200 outline-none active:scale-95 group"
              aria-label="Home Tab"
            >
              <div className="relative flex items-center justify-center">
                <Home
                  size={18}
                  strokeWidth={activeTab === 'home' ? 2.5 : 2}
                  className={`transition-all duration-300 ${
                    activeTab === 'home'
                      ? isDark
                        ? 'text-white drop-shadow-[0_0_12px_rgba(255,255,255,0.75)] scale-105'
                        : 'text-indigo-600 drop-shadow-[0_2px_8px_rgba(99,102,241,0.5)] scale-105'
                      : isDark
                      ? 'text-gray-400 group-hover:text-gray-200'
                      : 'text-gray-500 group-hover:text-gray-800'
                  }`}
                />
              </div>
              <span
                className={`text-[9px] font-black tracking-wider mt-0.5 transition-all duration-300 ${
                  activeTab === 'home'
                    ? isDark
                      ? 'text-white drop-shadow-sm'
                      : 'text-indigo-700'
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
              className="flex-1 relative z-30 h-full flex flex-col items-center justify-center rounded-full transition-all duration-200 outline-none active:scale-95 group"
              aria-label="Owner Tab"
            >
              <div className="relative flex items-center justify-center w-5.5 h-5.5 rounded-full">
                <ImageWithFallback
                  src={ownerConfig.avatarUrl}
                  alt={ownerConfig.name}
                  fallbackText={ownerConfig.name}
                  className={`w-full h-full rounded-full object-cover transition-all duration-300 ${
                    activeTab === 'owner'
                      ? 'border-2 border-white shadow-[0_0_12px_rgba(255,255,255,0.7)] scale-105'
                      : 'opacity-75 grayscale-[20%] group-hover:grayscale-0 group-hover:opacity-100 border border-white/25'
                  }`}
                  containerClassName="w-full h-full rounded-full"
                />
              </div>
              <span
                className={`text-[9px] font-black tracking-wider mt-0.5 transition-all duration-300 ${
                  activeTab === 'owner'
                    ? isDark
                      ? 'text-white drop-shadow-sm'
                      : 'text-indigo-700'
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
              className="flex-1 relative z-30 h-full flex flex-col items-center justify-center rounded-full transition-all duration-200 outline-none active:scale-95 group"
              aria-label="Profile Tab"
            >
              <div className="relative flex items-center justify-center">
                <UserIcon
                  size={18}
                  strokeWidth={activeTab === 'profile' ? 2.5 : 2}
                  className={`transition-all duration-300 ${
                    activeTab === 'profile'
                      ? isDark
                        ? 'text-white drop-shadow-[0_0_12px_rgba(255,255,255,0.75)] scale-105'
                        : 'text-indigo-600 drop-shadow-[0_2px_8px_rgba(99,102,241,0.5)] scale-105'
                      : isDark
                      ? 'text-gray-400 group-hover:text-gray-200'
                      : 'text-gray-500 group-hover:text-gray-800'
                  }`}
                />
              </div>
              <span
                className={`text-[9px] font-black tracking-wider mt-0.5 transition-all duration-300 ${
                  activeTab === 'profile'
                    ? isDark
                      ? 'text-white drop-shadow-sm'
                      : 'text-indigo-700'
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
