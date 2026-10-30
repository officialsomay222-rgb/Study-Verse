import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Home, User as UserIcon } from 'lucide-react';
import { OwnerConfig, ThemeId, GlassSettings } from '../types';
import { ImageWithFallback } from './ImageWithFallback';
import { releaseGpuLayers } from '../utils/gpuLayerManager';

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
  themeId,
  isHidden = false,
  glassSettings,
  onPressChange,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  
  // Track active tab locally
  const [internalTab, setInternalTab] = useState<'home' | 'owner' | 'profile'>(activeTab);
  const [isPressed, setIsPressed] = useState(false);
  const [rippleKey, setRippleKey] = useState<number>(0);

  // Optical magnification state per tab (lightweight)
  const [activeTabIdx, setActiveTabIdx] = useState<number>(() => (activeTab === 'home' ? 0 : activeTab === 'owner' ? 1 : 2));

  // Determine if running inside the Android App (full screen) vs regular Web browser
  const [isAndroidApp, setIsAndroidApp] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const hasBridge = Boolean((window as any).AndroidApp);
      const isWv = typeof navigator !== 'undefined' && /;\s*wv\b/i.test(navigator.userAgent);
      const isStandalone = typeof window.matchMedia === 'function' && (
        window.matchMedia('(display-mode: standalone)').matches ||
        window.matchMedia('(display-mode: fullscreen)').matches
      );
      const hasClass = typeof document !== 'undefined' && document.documentElement.classList.contains('android-app');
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
      const measured = testEl.offsetHeight || parseFloat(window.getComputedStyle(testEl).height) || 0;
      document.documentElement.removeChild(testEl);
      setSafeAreaBottom(measured);
    };

    measureInset();
    window.addEventListener('resize', measureInset);
    window.addEventListener('orientationchange', measureInset);
    return () => {
      window.removeEventListener('resize', measureInset);
      window.removeEventListener('orientationchange', measureInset);
    };
  }, []);

  // Compute exact bottom positioning based on Web vs Android Island Swipe vs 3-Button Nav
  const getBottomOffset = useCallback(() => {
    // 1. Regular desktop/tablet/mobile Web browser -> 10px from bottom edge
    if (!isAndroidApp) {
      return 'calc(env(safe-area-inset-bottom, 0px) + 10px)';
    }

    // 2. Android App (Full Screen)
    const mode = glassSettings?.navBarMode || 'auto';

    // Explicit Island Swipe / Gesture Navigation -> decreased gap (~20px total)
    if (mode === 'island-swipe') {
      return 'calc(max(env(safe-area-inset-bottom, 0px), 14px) + 6px)';
    }

    // Explicit 3-Button Navigation -> safe clearance above 48px buttons (~56px total)
    if (mode === 'three-button') {
      return 'calc(max(env(safe-area-inset-bottom, 0px), 48px) + 8px)';
    }

    // Auto-detect mode:
    // If device reports a tall inset (>= 36px), 3-button navigation is active
    if (safeAreaBottom >= 36) {
      return 'calc(env(safe-area-inset-bottom, 48px) + 8px)';
    }

    // If screen height diff indicates 48px system navigation bar:
    if (typeof window !== 'undefined') {
      const availDiff = window.screen.height - window.screen.availHeight;
      if (availDiff >= 40 && availDiff <= 72) {
        return 'calc(max(env(safe-area-inset-bottom, 0px), 48px) + 8px)';
      }
    }

    // Default for modern Android is Island Swipe (gesture navigation bar)
    // Decreased gap: sits cleanly 6-8px directly above the island swipe indicator
    return 'calc(max(env(safe-area-inset-bottom, 0px), 14px) + 6px)';
  }, [isAndroidApp, glassSettings?.navBarMode, safeAreaBottom]);

  // Direct GPU motion tracking refs (completely bypass React re-render thrashing on drag)
  const isInteractingRef = useRef(false);
  const startXRef = useRef<number>(0);
  const startProgressRef = useRef<number>(activeTab === 'home' ? 0 : activeTab === 'owner' ? 0.5 : 1);
  const currentProgressRef = useRef<number>(activeTab === 'home' ? 0 : activeTab === 'owner' ? 0.5 : 1);
  const lastXRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const velocityRef = useRef<number>(0);
  const rafIdRef = useRef<number | null>(null);

  // Helper to trigger haptics safely
  const triggerHaptic = useCallback((strength: 'soft' | 'medium' | 'stretch' = 'soft') => {
    try {
      if (typeof window !== 'undefined' && 'navigator' in window && navigator.vibrate) {
        if (strength === 'stretch') {
          navigator.vibrate([6, 8]);
        } else if (strength === 'medium') {
          navigator.vibrate(8);
        } else {
          navigator.vibrate(4);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  // Update bubble DOM directly for 120fps/60fps GPU acceleration without React re-render lag
  const applyBubbleTransform = useCallback((progress: number, scaleX: number, scaleY: number, skew: number) => {
    if (!bubbleRef.current) return;
    const translateXPercent = progress * 200; // 0% -> 100% -> 200%
    bubbleRef.current.style.transform = `translate3d(${translateXPercent}%, 0px, 0px) scale3d(${scaleX}, ${scaleY}, 1) skewX(${skew}deg)`;
    
    if (shadowRef.current) {
      shadowRef.current.style.transform = `translate3d(${translateXPercent}%, 0px, 0px) scale3d(${scaleX * 0.95}, 1, 1)`;
    }
  }, []);

  // Position bubble at rest based on tab
  const setBubbleToTab = useCallback((tab: 'home' | 'owner' | 'profile', animate = true) => {
    const idx = tab === 'home' ? 0 : tab === 'owner' ? 1 : 2;
    const targetProgress = idx * 0.5;
    currentProgressRef.current = targetProgress;
    setActiveTabIdx(idx);

    if (bubbleRef.current) {
      bubbleRef.current.style.transition = animate 
        ? 'transform 360ms cubic-bezier(0.19, 1, 0.22, 1)' 
        : 'none';
      bubbleRef.current.style.willChange = animate ? 'transform' : 'auto';
      applyBubbleTransform(targetProgress, 1, 1, 0);

      if (animate) {
        setTimeout(() => {
          if (!isInteractingRef.current && bubbleRef.current) {
            bubbleRef.current.style.willChange = 'auto'; // release GPU texture
          }
        }, 380);
      }
    }
  }, [applyBubbleTransform]);

  // Synchronize when external activeTab changes
  useEffect(() => {
    setInternalTab(activeTab);
    if (!isInteractingRef.current) {
      setBubbleToTab(activeTab, true);
    }
  }, [activeTab, setBubbleToTab]);

  // Cleanup on unmount to release GPU layers
  useEffect(() => {
    return () => {
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
      if (bubbleRef.current) bubbleRef.current.style.willChange = 'auto';
      releaseGpuLayers(bubbleRef.current);
    };
  }, []);

  // Pointer Down: Instant liquid hold deformation (100% GPU accelerated)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    isInteractingRef.current = true;
    setIsPressed(true);
    onPressChange?.(true);

    const clientX = e.clientX;
    startXRef.current = clientX;
    lastXRef.current = clientX;
    lastTimeRef.current = performance.now();
    velocityRef.current = 0;
    startProgressRef.current = currentProgressRef.current;

    setRippleKey(prev => prev + 1);
    triggerHaptic('soft');

    if (bubbleRef.current) {
      bubbleRef.current.style.transition = 'none';
      bubbleRef.current.style.willChange = 'transform';
      // Viscous liquid volume preservation: stretch vertically & slight cushion horizontally
      applyBubbleTransform(currentProgressRef.current, 1.15, 1.45, 0);
    }

    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  // Pointer Move: Ultra-smooth 60/120fps direct hardware interpolation
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isInteractingRef.current || !trackRef.current) return;

    const clientX = e.clientX;
    
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
    }

    rafIdRef.current = requestAnimationFrame(() => {
      if (!trackRef.current) return;
      const rect = trackRef.current.getBoundingClientRect();
      const availableWidth = rect.width;
      if (availableWidth <= 0) return;

      const now = performance.now();
      const dt = Math.max(1, now - lastTimeRef.current);
      const dx = clientX - lastXRef.current;
      const instantVelocity = dx / dt;
      lastXRef.current = clientX;
      lastTimeRef.current = now;

      const smoothedVelocity = Math.max(-2.5, Math.min(2.5, velocityRef.current * 0.35 + instantVelocity * 0.65));
      velocityRef.current = smoothedVelocity;

      const trackSpan = availableWidth * (2 / 3);
      const deltaX = clientX - startXRef.current;
      const deltaProgress = deltaX / trackSpan;
      const rawProgress = startProgressRef.current + deltaProgress;

      // Rubber-band edge elasticity
      let clampedProgress: number;
      if (rawProgress < 0) {
        clampedProgress = rawProgress * 0.16;
      } else if (rawProgress > 1) {
        clampedProgress = 1 + (rawProgress - 1) * 0.16;
      } else {
        clampedProgress = rawProgress;
      }

      currentProgressRef.current = clampedProgress;

      // Liquid deformation (Callstack fluid dynamic):
      const absSpeed = Math.abs(smoothedVelocity);
      const dynamicScaleX = 1.15 + Math.min(0.25, absSpeed * 0.14);
      // Volume preservation: when stretching X, slight reduction in Y
      const dynamicScaleY = 1.42 - Math.min(0.12, absSpeed * 0.06);
      const dynamicTilt = Math.max(-7.0, Math.min(7.0, smoothedVelocity * 2.6));

      applyBubbleTransform(clampedProgress, dynamicScaleX, dynamicScaleY, dynamicTilt);

      // Lightweight milestone haptic tick
      const approxTab = clampedProgress < 0.28 ? 0 : clampedProgress < 0.72 ? 1 : 2;
      if (approxTab !== activeTabIdx) {
        setActiveTabIdx(approxTab);
        triggerHaptic('soft');
      }
    });
  };

  // Pointer Up: Fluid snap back to target tab
  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isInteractingRef.current) return;
    if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current);

    isInteractingRef.current = false;
    setIsPressed(false);
    onPressChange?.(false);

    const deltaX = e.clientX - startXRef.current;
    let targetIndex = activeTabIdx;

    if (Math.abs(deltaX) < 8 && trackRef.current) {
      // Direct tap detection
      const rect = trackRef.current.getBoundingClientRect();
      const fraction = (e.clientX - rect.left) / rect.width;
      targetIndex = fraction < 0.333 ? 0 : fraction < 0.666 ? 1 : 2;
    } else {
      const velocity = velocityRef.current;
      const progress = currentProgressRef.current;
      if (velocity > 0.4 && progress < 0.85) {
        targetIndex = progress < 0.35 ? 1 : 2;
      } else if (velocity < -0.4 && progress > 0.15) {
        targetIndex = progress > 0.65 ? 1 : 0;
      } else {
        if (progress < 0.3) targetIndex = 0;
        else if (progress < 0.7) targetIndex = 1;
        else targetIndex = 2;
      }
    }

    const targetTab = TABS[targetIndex];
    setInternalTab(targetTab);
    setActiveTab(targetTab);
    setBubbleToTab(targetTab, true);
    setRippleKey(prev => prev + 1);
    triggerHaptic('medium');

    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePointerCancel = () => {
    if (!isInteractingRef.current) return;
    if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current);
    isInteractingRef.current = false;
    setIsPressed(false);
    onPressChange?.(false);
    setBubbleToTab(internalTab, true);
  };

  // Direct Tab Click
  const handleTabClick = (tab: 'home' | 'owner' | 'profile') => {
    if (isInteractingRef.current) return;
    setInternalTab(tab);
    setActiveTab(tab);
    setBubbleToTab(tab, true);
    setRippleKey(prev => prev + 1);
    triggerHaptic('soft');
  };

  // Theme-aware liquid glass glow
  const getThemeAccentGlow = () => {
    switch (themeId) {
      case 'full-of-glass':
        return 'from-cyan-400/40 via-sky-300/30 to-white/40 text-cyan-200';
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

  const isFullOfGlass = themeId === 'full-of-glass';

  return (
    <nav
      aria-label="Bottom Navigation"
      className={`fixed left-1/2 -translate-x-1/2 w-[84%] sm:w-[316px] max-w-[324px] z-40 select-none liquid-gpu-layer ${
        isHidden ? 'translate-y-32 opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
      }`}
      style={{
        bottom: getBottomOffset(),
        transition: 'transform 300ms cubic-bezier(0.16, 1, 0.3, 1), opacity 300ms ease',
      }}
    >
      {/* Bottom Ambient Grounding Shadow */}
      <div 
        className={`absolute inset-x-4 rounded-full pointer-events-none -z-10 transition-transform duration-200 ${
          isPressed ? '-bottom-4.5 h-10 scale-105 opacity-90' : '-bottom-3 h-8 scale-100 opacity-60'
        } ${
          isFullOfGlass
            ? 'bg-cyan-500/25 blur-xl'
            : isDark
            ? 'bg-black/85 blur-xl'
            : 'bg-indigo-500/20 blur-lg'
        }`}
        aria-hidden="true"
      />

      {/* Outer Floating Liquid Glass Capsule Shell */}
      <div className={`relative rounded-full p-[1px] transition-transform duration-200 ${
        isPressed
          ? 'shadow-[0_24px_50px_rgba(0,0,0,0.65)] -translate-y-0.5'
          : 'shadow-[0_16px_40px_rgba(0,0,0,0.5)] translate-y-0'
      } ${
        isFullOfGlass ? 'shadow-[0_18px_45px_rgba(6,182,212,0.22),0_8px_20px_rgba(0,0,0,0.4)]' : ''
      }`}>
        
        {/* Prismatic Rainbow Refraction Rim - Omitted in low-end phone mode for 0% blur strain */}
        {!glassSettings?.lowEndPerformanceMode && (
          <div
            className={`absolute -inset-[1px] rounded-full bg-gradient-to-r from-cyan-400/40 via-indigo-400/20 via-pink-400/35 via-amber-300/30 to-cyan-400/40 pointer-events-none transition-opacity duration-200 ${
              isPressed ? 'opacity-90' : isFullOfGlass ? 'opacity-65' : 'opacity-35'
            }`}
            style={{ filter: 'blur(1px)' }}
            aria-hidden="true"
          />
        )}

        {/* Crystalline Glass Perimeter Border */}
        <div
          className={`absolute inset-0 rounded-full pointer-events-none z-10 ${
            isFullOfGlass
              ? 'border border-white/55'
              : isDark
              ? 'border border-white/[0.22]'
              : 'border border-black/10 dark:border-white/85'
          }`}
          aria-hidden="true"
        />

        {/* Liquid Glass Capsule Main Body Track */}
        <div
          ref={trackRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          style={{
            backdropFilter: glassSettings ? `blur(${Math.max(glassSettings.blur, 4)}px) saturate(180%)` : undefined,
            WebkitBackdropFilter: glassSettings ? `blur(${Math.max(glassSettings.blur, 4)}px) saturate(180%)` : undefined,
          }}
          className={`relative h-[60px] rounded-full px-1.5 py-1 flex items-center touch-none cursor-grab active:cursor-grabbing backdrop-blur-2xl liquid-glass-dock overflow-visible ${
            isFullOfGlass
              ? 'bg-white/[0.08] shadow-[inset_0_2px_4px_rgba(255,255,255,0.55),inset_0_-2px_4px_rgba(255,255,255,0.15)]'
              : isDark
              ? 'bg-[#0E1322]/85 shadow-[inset_0_1.5px_2px_rgba(255,255,255,0.32),inset_0_-1.5px_2px_rgba(0,0,0,0.45)]'
              : 'bg-white/85 shadow-[inset_0_1.5px_2px_rgba(255,255,255,0.95),inset_0_-1px_2px_rgba(99,102,241,0.1)]'
          }`}
        >
          {/* Top Edge Specular Glint Crescent */}
          <div 
            className="absolute top-0 inset-x-6 h-[1.5px] bg-gradient-to-r from-transparent via-white/90 to-transparent pointer-events-none z-10" 
            aria-hidden="true"
          />

          {/* INNER TRACK FOR SLIDING BUBBLE */}
          <div className="relative w-full h-full flex items-center overflow-visible">
            
            {/* REALISTIC SLIDING & STRETCHING LIQUID GLASS BUBBLE (100% GPU ANIMATED) */}
            <div
              ref={bubbleRef}
              className="absolute inset-y-0.5 pointer-events-none z-20"
              style={{
                width: '33.3333%',
                transform: `translate3d(${activeTabIdx * 100}%, 0px, 0px) scale3d(1, 1, 1)`,
                transformOrigin: 'center center',
              }}
            >
              {/* Expanding Liquid Shockwave Ripple Ring */}
              <div 
                key={rippleKey}
                className="absolute inset-0 m-auto w-12 h-12 rounded-full border border-white/60 pointer-events-none animate-liquid-ripple"
                aria-hidden="true"
              />

              {/* Dedicated Bottom Droplet Shadow */}
              <div
                ref={shadowRef}
                className={`absolute -bottom-3 inset-x-2 h-4 rounded-full pointer-events-none transition-opacity duration-150 ${
                  isPressed ? 'opacity-85' : 'opacity-35'
                } ${
                  isFullOfGlass
                    ? 'bg-cyan-950/60 blur-[6px]'
                    : isDark
                    ? 'bg-black/90 blur-[7px]'
                    : 'bg-indigo-950/35 blur-[5px]'
                }`}
                style={{
                  display: glassSettings?.lowEndPerformanceMode ? 'none' : 'block',
                }}
                aria-hidden="true"
              />

              {/* Droplet Glass Body - Genuine Multi-Specular Liquid Refraction */}
              <div
                style={{
                  backdropFilter: glassSettings ? `blur(${Math.max(glassSettings.blur, 4)}px) saturate(200%)` : undefined,
                  WebkitBackdropFilter: glassSettings ? `blur(${Math.max(glassSettings.blur, 4)}px) saturate(200%)` : undefined,
                }}
                className={`w-full h-full rounded-full relative overflow-visible liquid-refractive-bubble ${
                  isFullOfGlass
                    ? isPressed
                      ? 'bg-gradient-to-b from-white/[0.28] via-white/[0.12] to-white/[0.04] border-[1.5px] border-white/80 shadow-[0_16px_36px_rgba(0,0,0,0.6),inset_0_2px_4px_rgba(255,255,255,0.95),inset_0_-2px_4px_rgba(255,255,255,0.3)]'
                      : 'bg-gradient-to-b from-white/[0.22] via-white/[0.08] to-white/[0.02] border-[1.5px] border-white/60 shadow-[0_8px_22px_rgba(0,0,0,0.4),inset_0_1.5px_3px_rgba(255,255,255,0.85),inset_0_-1.5px_2px_rgba(255,255,255,0.2)]'
                    : isDark
                    ? isPressed
                      ? 'bg-gradient-to-b from-white/[0.20] via-white/[0.08] to-transparent border-[1.5px] border-white/60 shadow-[0_16px_36px_rgba(0,0,0,0.7),inset_0_1.5px_3px_rgba(255,255,255,0.7),inset_0_-2px_4px_rgba(0,0,0,0.5)]'
                      : 'bg-gradient-to-b from-white/[0.14] via-white/[0.05] to-transparent border border-white/35 shadow-[0_8px_20px_rgba(0,0,0,0.45),inset_0_1px_2px_rgba(255,255,255,0.45)]'
                    : isPressed
                      ? 'bg-gradient-to-b from-white/40 via-white/20 to-white/10 border-[1.5px] border-white/90 shadow-[0_14px_32px_rgba(99,102,241,0.25),inset_0_1.5px_3px_rgba(255,255,255,0.9),inset_0_-1.5px_3px_rgba(99,102,241,0.12)]'
                      : 'bg-gradient-to-b from-white/30 via-white/15 to-white/05 border border-white/70 shadow-[0_6px_18px_rgba(99,102,241,0.12),inset_0_1px_2px_rgba(255,255,255,0.55)]'
                }`}
              >
                {/* Meniscus Refraction Ring */}
                <div 
                  className={`absolute inset-[1px] rounded-full border pointer-events-none ${
                    isFullOfGlass ? 'border-white/40' : isDark ? 'border-white/30' : 'border-indigo-400/40 dark:border-white/50'
                  } ${isPressed ? 'opacity-95' : 'opacity-40'}`} 
                  aria-hidden="true" 
                />

                {/* Iridescent Refraction Prism Sheen - Omitted in low-end mode */}
                {!glassSettings?.lowEndPerformanceMode && (
                  <div
                    className={`absolute inset-0 rounded-full bg-gradient-to-tr from-cyan-400/30 via-fuchsia-400/25 to-amber-300/30 pointer-events-none mix-blend-overlay ${
                      isPressed ? 'opacity-90' : isFullOfGlass ? 'opacity-55' : 'opacity-35'
                    }`}
                    aria-hidden="true"
                  />
                )}

                {/* Brilliant Meniscus Crescent Highlight (Top Curve) */}
                <div 
                  className={`absolute top-[1.5px] inset-x-3 h-[2px] rounded-full bg-gradient-to-r from-transparent via-white to-transparent pointer-events-none ${
                    isPressed ? 'opacity-100 scale-x-110' : 'opacity-75 scale-x-90'
                  }`}
                  style={{
                    boxShadow: '0 0 6px rgba(255, 255, 255, 0.85)',
                  }}
                  aria-hidden="true" 
                />

                {/* Convex Lens Reflection Glint */}
                <div
                  className="absolute top-1 left-2.5 right-2.5 h-2.5 rounded-full bg-gradient-to-b from-white/45 to-transparent blur-[0.5px] pointer-events-none"
                  style={{
                    opacity: isPressed ? 0.95 : 0.6,
                  }}
                  aria-hidden="true"
                />

                {/* Bottom Caustic Reflection Arc */}
                <div 
                  className={`absolute bottom-[2px] inset-x-3.5 h-[1.5px] rounded-full bg-gradient-to-r from-transparent via-white/90 to-transparent pointer-events-none ${
                    isPressed ? 'opacity-100' : 'opacity-55'
                  }`} 
                  aria-hidden="true" 
                />

                {/* Theme-colored Caustic Liquid Glow Core - Omitted in low-end mode */}
                {!glassSettings?.lowEndPerformanceMode && (
                  <div
                    className={`absolute -bottom-1 inset-x-2 h-4 blur-[5px] rounded-full bg-gradient-to-r pointer-events-none ${
                      isPressed ? 'opacity-90' : 'opacity-40'
                    } ${getThemeAccentGlow()}`}
                    aria-hidden="true"
                  />
                )}
              </div>
            </div>

            {/* TAB 1: HOME */}
            <button
              type="button"
              onClick={() => handleTabClick('home')}
              className="flex-1 relative z-30 h-full flex flex-col items-center justify-center rounded-full outline-none group origin-center"
              aria-label="Home Tab"
            >
              <div className="relative flex items-center justify-center">
                <Home
                  size={18}
                  strokeWidth={internalTab === 'home' ? 2.5 : 2}
                  className={`transition-all duration-200 ${
                    internalTab === 'home'
                      ? isFullOfGlass
                        ? 'text-cyan-200 drop-shadow-[0_0_12px_rgba(103,232,249,0.9)] scale-105'
                        : isDark
                        ? 'text-white drop-shadow-[0_0_12px_rgba(255,255,255,0.85)] scale-105'
                        : 'text-indigo-600 drop-shadow-[0_2px_8px_rgba(99,102,241,0.55)] scale-105'
                      : isDark || isFullOfGlass
                      ? 'text-gray-400 group-hover:text-gray-200'
                      : 'text-gray-500 group-hover:text-gray-800'
                  }`}
                />
              </div>
              <span
                className={`text-[9px] font-black tracking-wider mt-0.5 transition-all duration-200 ${
                  internalTab === 'home'
                    ? isFullOfGlass
                      ? 'text-cyan-200 drop-shadow-sm font-black'
                      : isDark
                      ? 'text-white drop-shadow-sm'
                      : 'text-indigo-700'
                    : isDark || isFullOfGlass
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
              onClick={() => handleTabClick('owner')}
              className="flex-1 relative z-30 h-full flex flex-col items-center justify-center rounded-full outline-none group origin-center"
              aria-label="Owner Tab"
            >
              <div className="relative flex items-center justify-center w-5.5 h-5.5 rounded-full">
                <ImageWithFallback
                  src={ownerConfig.avatarUrl}
                  alt={ownerConfig.name}
                  fallbackText={ownerConfig.name}
                  className={`w-full h-full rounded-full object-cover transition-all duration-200 ${
                    internalTab === 'owner'
                      ? isFullOfGlass
                        ? 'border-2 border-cyan-300 shadow-[0_0_14px_rgba(103,232,249,0.9)] scale-105'
                        : 'border-2 border-white shadow-[0_0_12px_rgba(255,255,255,0.7)] scale-105'
                      : 'opacity-75 grayscale-[20%] group-hover:grayscale-0 group-hover:opacity-100 border border-white/25'
                  }`}
                  containerClassName="w-full h-full rounded-full"
                />
              </div>
              <span
                className={`text-[9px] font-black tracking-wider mt-0.5 transition-all duration-200 ${
                  internalTab === 'owner'
                    ? isFullOfGlass
                      ? 'text-cyan-200 drop-shadow-sm font-black'
                      : isDark
                      ? 'text-white drop-shadow-sm'
                      : 'text-indigo-700'
                    : isDark || isFullOfGlass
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
              onClick={() => handleTabClick('profile')}
              className="flex-1 relative z-30 h-full flex flex-col items-center justify-center rounded-full outline-none group origin-center"
              aria-label="Profile Tab"
            >
              <div className="relative flex items-center justify-center">
                <UserIcon
                  size={18}
                  strokeWidth={internalTab === 'profile' ? 2.5 : 2}
                  className={`transition-all duration-200 ${
                    internalTab === 'profile'
                      ? isFullOfGlass
                        ? 'text-cyan-200 drop-shadow-[0_0_12px_rgba(103,232,249,0.9)] scale-105'
                        : isDark
                        ? 'text-white drop-shadow-[0_0_12px_rgba(255,255,255,0.85)] scale-105'
                        : 'text-indigo-600 drop-shadow-[0_2px_8px_rgba(99,102,241,0.55)] scale-105'
                      : isDark || isFullOfGlass
                      ? 'text-gray-400 group-hover:text-gray-200'
                      : 'text-gray-500 group-hover:text-gray-800'
                  }`}
                />
              </div>
              <span
                className={`text-[9px] font-black tracking-wider mt-0.5 transition-all duration-200 ${
                  internalTab === 'profile'
                    ? isFullOfGlass
                      ? 'text-cyan-200 drop-shadow-sm font-black'
                      : isDark
                      ? 'text-white drop-shadow-sm'
                      : 'text-indigo-700'
                    : isDark || isFullOfGlass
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
