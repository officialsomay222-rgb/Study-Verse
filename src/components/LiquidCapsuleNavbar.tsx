import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Home, User as UserIcon } from 'lucide-react';
import { OwnerConfig, ThemeId, GlassSettings } from '../types';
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
  themeId,
  isHidden = false,
  glassSettings,
  onPressChange,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  
  // Local active tab tracking to ensure zero rubberbanding or backward jumping on release
  const [internalTab, setInternalTab] = useState<'home' | 'owner' | 'profile'>(activeTab);
  
  // State for press/hold stretch & drag
  const [isPressed, setIsPressed] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [rippleKey, setRippleKey] = useState<number>(0);

  // Position: 0 (home), 0.5 (owner), 1.0 (profile)
  const [dragProgress, setDragProgress] = useState<number>(() => {
    return activeTab === 'home' ? 0 : activeTab === 'owner' ? 0.5 : 1;
  });

  // Stretch deformation values
  // stretchScaleX: stretches outwards horizontally when held/dragged
  // stretchScaleY: extends prominently outside top and bottom borders (never narrow)
  // tiltSkew: dynamic angle tilt when swiftly moving left/right
  const [stretchScaleX, setStretchScaleX] = useState<number>(1);
  const [stretchScaleY, setStretchScaleY] = useState<number>(1);
  const [tiltSkew, setTiltSkew] = useState<number>(0);
  const [dragVelocity, setDragVelocity] = useState<number>(0);

  const startXRef = useRef<number>(0);
  const startBubbleProgressRef = useRef<number>(0);
  const lastXRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);
  const velocityRef = useRef<number>(0);
  const holdTimerRef = useRef<NodeJS.Timeout | null>(null);
  const rafIdRef = useRef<number | null>(null);

  // Notify parent of press state for cinematic background depth blur & unzoom
  const updatePressed = useCallback((pressed: boolean) => {
    setIsPressed(pressed);
    onPressChange?.(pressed);
  }, [onPressChange]);

  // Synchronize internalTab and dragProgress when external activeTab changes
  useEffect(() => {
    setInternalTab(activeTab);
    if (!isPressed && !isDragging) {
      const targetP = activeTab === 'home' ? 0 : activeTab === 'owner' ? 0.5 : 1;
      setDragProgress(targetP);
      setStretchScaleX(1);
      setStretchScaleY(1);
      setTiltSkew(0);
      setDragVelocity(0);
    }
  }, [activeTab, isPressed, isDragging]);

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

  // Map clientX directly to a target tab index for tap clicks
  const calculateTabFromX = useCallback((clientX: number): { index: number; targetTab: 'home' | 'owner' | 'profile' } => {
    if (!trackRef.current) return { index: 0, targetTab: 'home' };
    const rect = trackRef.current.getBoundingClientRect();
    const availableWidth = rect.width;
    if (availableWidth <= 0) return { index: 0, targetTab: 'home' };

    const rawX = clientX - rect.left;
    const fraction = rawX / availableWidth;
    let index = 0;
    if (fraction < 0.333) index = 0;
    else if (fraction < 0.666) index = 1;
    else index = 2;

    return { index, targetTab: TABS[index] };
  }, []);

  // Pointer Down (Touch or Mouse hold)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    
    updatePressed(true);
    startXRef.current = e.clientX;
    lastXRef.current = e.clientX;
    lastTimeRef.current = performance.now();
    velocityRef.current = 0;

    // Start from the BUBBLE's CURRENT resting position (never jumps backward!)
    startBubbleProgressRef.current = dragProgress;

    // Trigger liquid ripple
    setRippleKey(prev => prev + 1);

    // Immediately trigger fluid press stretch (extends outward symmetrically from top and bottom)
    setStretchScaleX(1.24);
    setStretchScaleY(1.52);
    triggerHaptic('soft');

    // Deep hold stretch after 80ms if sustained (bulges prominently outside top and bottom borders, never narrow)
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    holdTimerRef.current = setTimeout(() => {
      setStretchScaleX(1.34);
      setStretchScaleY(1.65);
      triggerHaptic('stretch');
    }, 80);

    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  // Pointer Move (Relative 1:1 fluid dragging & velocity-based elongation)
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPressed) return;

    const clientX = e.clientX;
    const distFromStart = Math.abs(clientX - startXRef.current);
    
    if (distFromStart > 3 && !isDragging) {
      setIsDragging(true);
    }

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
      const instantaneousVelocity = dx / dt; // px per ms
      lastXRef.current = clientX;
      lastTimeRef.current = now;

      // Low-pass filtered velocity for silky-smooth motion response
      const smoothedVelocity = Math.max(-2.4, Math.min(2.4, velocityRef.current * 0.35 + instantaneousVelocity * 0.65));
      velocityRef.current = smoothedVelocity;
      setDragVelocity(smoothedVelocity);

      // DELTA-BASED TRACKING:
      // Distance between tab 0 center and tab 2 center is (2/3) of track width.
      const trackSpan = availableWidth * (2 / 3);
      const deltaX = clientX - startXRef.current;
      const deltaProgress = deltaX / trackSpan;
      const rawProgress = startBubbleProgressRef.current + deltaProgress;

      // Tight rubber-band resistance at track edges
      let clampedProgress: number;
      if (rawProgress < 0) {
        clampedProgress = rawProgress * 0.18;
      } else if (rawProgress > 1) {
        clampedProgress = 1 + (rawProgress - 1) * 0.18;
      } else {
        clampedProgress = rawProgress;
      }

      setDragProgress(clampedProgress);

      // Organic Fluid Viscosity stretch physics:
      const absSpeed = Math.abs(smoothedVelocity);
      const dynamicStretchX = 1.25 + Math.min(0.22, absSpeed * 0.12);
      const dynamicStretchY = 1.54 + Math.min(0.14, absSpeed * 0.08);
      const dynamicTilt = Math.max(-6.5, Math.min(6.5, smoothedVelocity * 3.0));

      setStretchScaleX(dynamicStretchX);
      setStretchScaleY(dynamicStretchY);
      setTiltSkew(dynamicTilt);

      // Light haptic snap as bubble passes tab milestones
      const currentIdx = clampedProgress < 0.28 ? 0 : clampedProgress < 0.72 ? 1 : 2;
      const activeIdx = internalTab === 'home' ? 0 : internalTab === 'owner' ? 1 : 2;
      if (currentIdx !== activeIdx && Math.abs(clampedProgress - (currentIdx * 0.5)) < 0.06) {
        triggerHaptic('soft');
      }
    });
  };

  // Pointer Up / Release (Liquid spring snap-back to target tab without backward hitching)
  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current);

    updatePressed(false);
    setIsDragging(false);
    setDragVelocity(0);

    const deltaX = e.clientX - startXRef.current;
    let targetIndex = 0;

    // Check if it was a quick tap or a drag
    if (Math.abs(deltaX) < 8) {
      const { index } = calculateTabFromX(e.clientX);
      targetIndex = index;
    } else {
      const velocity = velocityRef.current;
      if (velocity > 0.42 && dragProgress < 0.9) {
        targetIndex = dragProgress < 0.35 ? 1 : 2;
      } else if (velocity < -0.42 && dragProgress > 0.1) {
        targetIndex = dragProgress > 0.65 ? 1 : 0;
      } else {
        if (dragProgress < 0.28) targetIndex = 0;
        else if (dragProgress < 0.72) targetIndex = 1;
        else targetIndex = 2;
      }
    }

    const targetTab = TABS[targetIndex];
    const targetProgress = targetIndex === 0 ? 0 : targetIndex === 1 ? 0.5 : 1;

    // Trigger snap ripple wave
    setRippleKey(prev => prev + 1);

    // Immediately commit the destination tab locally
    setInternalTab(targetTab);
    setDragProgress(targetProgress);
    setActiveTab(targetTab);
    
    // Elastic viscous bounce back to rest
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
    updatePressed(false);
    setIsDragging(false);
    setDragVelocity(0);
    const targetP = internalTab === 'home' ? 0 : internalTab === 'owner' ? 0.5 : 1;
    setDragProgress(targetP);
    setStretchScaleX(1);
    setStretchScaleY(1);
    setTiltSkew(0);
  };

  // Direct Tab Click
  const handleTabClick = (tab: 'home' | 'owner' | 'profile', index: number) => {
    if (isDragging) return;
    setInternalTab(tab);
    setDragProgress(index === 0 ? 0 : index === 1 ? 0.5 : 1);
    setActiveTab(tab);
    setRippleKey(prev => prev + 1);
    // Micro stretch pulse on click without narrowing
    setStretchScaleX(1.18);
    setStretchScaleY(1.32);
    setTimeout(() => {
      setStretchScaleX(1);
      setStretchScaleY(1);
    }, 200);
    triggerHaptic('soft');
  };

  // Bubble position: 0 (tab 0), 100% (tab 1), 200% (tab 2)
  const translateXPercent = dragProgress * 200;

  // Optical Convex Lens Magnification Factors (0 to 1 continuous proximity to each tab)
  // Distance from tab center: Tab 0 at 0, Tab 1 at 0.5, Tab 2 at 1.0
  const prox0 = Math.max(0, 1 - Math.abs(dragProgress - 0) * 2.8);
  const prox1 = Math.max(0, 1 - Math.abs(dragProgress - 0.5) * 2.8);
  const prox2 = Math.max(0, 1 - Math.abs(dragProgress - 1.0) * 2.8);

  // Dynamic lens scale & lift (icon zooms under the liquid glass droplet, unzooms smoothly when away)
  const lensScale0 = 1 + prox0 * 0.22;
  const lensScale1 = 1 + prox1 * 0.22;
  const lensScale2 = 1 + prox2 * 0.22;

  const lensLift0 = -prox0 * 2.5;
  const lensLift1 = -prox1 * 2.5;
  const lensLift2 = -prox2 * 2.5;

  // Theme-aware liquid glass glow
  const getThemeAccentGlow = () => {
    switch (themeId) {
      case 'full-of-glass':
        return 'from-cyan-400/45 via-sky-300/35 to-white/45 text-cyan-200';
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
      className={`fixed left-1/2 -translate-x-1/2 w-[84%] sm:w-[316px] max-w-[324px] z-40 transition-transform duration-300 select-none ${
        isHidden ? 'translate-y-32 opacity-0 pointer-events-none' : 'translate-y-0 opacity-100'
      }`}
      style={{
        bottom: 'calc(env(safe-area-inset-bottom, 12px) + 12px)',
      }}
    >
      {/* Bottom Ambient Blur Grounding under the capsule (Deepens and expands on hold for 3D elevation) */}
      <div 
        className={`absolute inset-x-3 rounded-full blur-2xl pointer-events-none -z-10 transition-all duration-300 ${
          isPressed ? '-bottom-5 h-12 scale-110 opacity-95' : '-bottom-3 h-8 scale-100 opacity-60'
        } ${
          isFullOfGlass
            ? 'bg-cyan-500/30'
            : isDark
            ? 'bg-black/90'
            : 'bg-indigo-500/25'
        }`}
        aria-hidden="true"
      />

      {/* Outer Floating Liquid Glass Capsule Shell (elevates with deeper multi-layered shadow on hold) */}
      <div className={`relative rounded-full p-[1px] group transition-all duration-300 ${
        isPressed
          ? 'shadow-[0_28px_60px_rgba(0,0,0,0.7),0_12px_28px_rgba(0,0,0,0.45)] -translate-y-0.5'
          : 'shadow-[0_20px_50px_rgba(0,0,0,0.55),0_6px_20px_rgba(0,0,0,0.35)] translate-y-0'
      } ${
        isFullOfGlass ? 'shadow-[0_20px_55px_rgba(6,182,212,0.25),0_8px_24px_rgba(0,0,0,0.4)]' : ''
      }`}>
        
        {/* Subtle Optical Prismatic Rainbow Refraction Rim */}
        <div
          className={`absolute -inset-[1px] rounded-full bg-gradient-to-r from-cyan-400/35 via-indigo-400/20 via-fuchsia-400/35 via-amber-300/25 to-cyan-400/35 blur-[2px] pointer-events-none transition-opacity duration-300 ${
            isPressed ? 'opacity-95 scale-y-105' : isFullOfGlass ? 'opacity-70' : 'opacity-40'
          }`}
          aria-hidden="true"
        />

        {/* Crystalline Glass Perimeter Border */}
        <div
          className={`absolute inset-0 rounded-full pointer-events-none z-10 ${
            isFullOfGlass
              ? 'border border-white/50'
              : isDark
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
          style={{
            backdropFilter: glassSettings ? `blur(${Math.max(glassSettings.blur, 4)}px) saturate(180%)` : undefined,
            WebkitBackdropFilter: glassSettings ? `blur(${Math.max(glassSettings.blur, 4)}px) saturate(180%)` : undefined,
          }}
          className={`relative h-[60px] rounded-full px-1.5 py-1 flex items-center touch-none cursor-grab active:cursor-grabbing backdrop-blur-2xl liquid-glass-dock overflow-visible ${
            isFullOfGlass
              ? 'bg-white/[0.08] shadow-[inset_0_2px_4px_rgba(255,255,255,0.55),inset_0_-2px_4px_rgba(255,255,255,0.15),0_18px_50px_rgba(0,0,0,0.45)]'
              : isDark
              ? 'bg-[#0E1322]/85 shadow-[inset_0_1.5px_2px_rgba(255,255,255,0.32),inset_0_-1.5px_2px_rgba(0,0,0,0.45)]'
              : 'bg-white/85 shadow-[inset_0_1.5px_2px_rgba(255,255,255,0.95),inset_0_-1px_2px_rgba(99,102,241,0.1)]'
          }`}
        >
          {/* Top Edge Specular Glint Crescent along capsule roof */}
          <div 
            className="absolute top-0 inset-x-6 h-[1.5px] bg-gradient-to-r from-transparent via-white/85 to-transparent pointer-events-none z-10" 
            aria-hidden="true"
          />

          {/* INNER TRACK CONTAINING THE SLIDING & STRETCHING LIQUID BUBBLE */}
          <div className="relative w-full h-full flex items-center overflow-visible">
            
            {/* REALISTIC SLIDING & STRETCHING LIQUID GLASS BUBBLE */}
            <div
              className="absolute inset-y-0.5 pointer-events-none z-20"
              style={{
                width: '33.3333%',
                transform: `translate3d(${translateXPercent}%, 0px, 0) scale(${stretchScaleX}, ${stretchScaleY}) skewX(${tiltSkew}deg)`,
                transformOrigin: 'center center',
                transition: isPressed
                  ? 'none'
                  : 'transform 380ms cubic-bezier(0.19, 1.25, 0.22, 1), opacity 240ms ease',
                willChange: 'transform',
              }}
            >
              {/* Concentric Expanding Liquid Shockwave Ripple Ring */}
              <div 
                key={rippleKey}
                className="absolute inset-0 m-auto w-12 h-12 rounded-full border border-white/60 pointer-events-none animate-liquid-ripple"
                aria-hidden="true"
              />

              {/* Dedicated Bottom Liquid Droplet Projection Blur & Shadow */}
              <div
                className={`absolute -bottom-4 inset-x-2 h-5 rounded-full blur-[9px] pointer-events-none transition-all ${
                  isPressed ? 'duration-75' : 'duration-300'
                } ${
                  isPressed 
                    ? 'opacity-90 scale-120 translate-y-1' 
                    : 'opacity-30 scale-95 translate-y-0'
                } ${
                  isFullOfGlass
                    ? 'bg-cyan-950/60 shadow-[0_8px_24px_rgba(6,182,212,0.5)]'
                    : isDark
                    ? 'bg-black/90 shadow-[0_8px_24px_rgba(0,0,0,0.95)]'
                    : 'bg-indigo-950/35 shadow-[0_6px_18px_rgba(99,102,241,0.4)]'
                }`}
                style={{
                  transform: `translateX(${-dragVelocity * 6}px)`,
                  display: glassSettings?.lowEndPerformanceMode ? 'none' : 'block',
                }}
                aria-hidden="true"
              />

              {/* Outer Liquid Glass Refraction Halo */}
              <div
                className={`absolute -inset-2.5 rounded-full blur-[10px] pointer-events-none transition-opacity duration-300 ${
                  isPressed ? 'opacity-95 scale-110' : 'opacity-25 scale-95'
                } ${getThemeAccentGlow()}`}
                style={{
                  display: glassSettings?.lowEndPerformanceMode ? 'none' : 'block',
                }}
                aria-hidden="true"
              />

              {/* Droplet Glass Body - Multi-layer Specular Refraction */}
              <div
                style={{
                  backdropFilter: glassSettings ? `blur(${glassSettings.blur}px) saturate(200%)` : undefined,
                  WebkitBackdropFilter: glassSettings ? `blur(${glassSettings.blur}px) saturate(200%)` : undefined,
                }}
                className={`w-full h-full rounded-full relative overflow-hidden backdrop-blur-xl transition-all ${
                  isPressed ? 'duration-75' : 'duration-300 ease-out'
                } ${
                  isFullOfGlass
                    ? isPressed
                      ? 'bg-gradient-to-b from-white/[0.28] via-white/[0.12] to-white/[0.04] border-[1.5px] border-white/75 shadow-[0_18px_40px_rgba(0,0,0,0.6),inset_0_2px_4px_rgba(255,255,255,0.95),inset_0_-2px_4px_rgba(255,255,255,0.3)]'
                      : 'bg-gradient-to-b from-white/[0.22] via-white/[0.08] to-white/[0.02] border-[1.5px] border-white/55 shadow-[0_10px_25px_rgba(0,0,0,0.45),inset_0_1.5px_3px_rgba(255,255,255,0.8),inset_0_-1.5px_2px_rgba(255,255,255,0.2)]'
                    : isDark
                    ? isPressed
                      ? 'bg-gradient-to-b from-white/[0.18] via-white/[0.07] to-transparent border-[1.5px] border-white/55 shadow-[0_18px_40px_rgba(0,0,0,0.7),inset_0_1.5px_3px_rgba(255,255,255,0.65),inset_0_-2px_4px_rgba(0,0,0,0.5)]'
                      : 'bg-gradient-to-b from-white/[0.14] via-white/[0.05] to-transparent border border-white/30 shadow-[0_8px_20px_rgba(0,0,0,0.45),inset_0_1px_2px_rgba(255,255,255,0.4)]'
                    : isPressed
                      ? 'bg-gradient-to-b from-white/35 via-white/18 to-white/08 border-[1.5px] border-white/85 shadow-[0_16px_36px_rgba(99,102,241,0.25),inset_0_1.5px_3px_rgba(255,255,255,0.85),inset_0_-1.5px_3px_rgba(99,102,241,0.12)]'
                      : 'bg-gradient-to-b from-white/30 via-white/15 to-white/05 border border-white/65 shadow-[0_6px_18px_rgba(99,102,241,0.12),inset_0_1px_2px_rgba(255,255,255,0.5)]'
                }`}
              >
                {/* Secondary inner glass perimeter meniscus refraction ring */}
                <div 
                  className={`absolute inset-[1px] rounded-full border transition-opacity duration-200 pointer-events-none ${
                    isFullOfGlass ? 'border-white/35' : isDark ? 'border-white/25' : 'border-white/45'
                  } ${isPressed ? 'opacity-90' : 'opacity-40'}`} 
                  aria-hidden="true" 
                />

                {/* Internal Refraction Prism Dispersion Sheen */}
                <div
                  className={`absolute inset-0 bg-gradient-to-tr from-cyan-400/25 via-fuchsia-400/20 to-amber-300/25 transition-opacity duration-200 pointer-events-none mix-blend-overlay ${
                    isPressed ? 'opacity-95' : isFullOfGlass ? 'opacity-50' : 'opacity-30'
                  }`}
                  style={{
                    transform: `translateX(${dragVelocity * 8}px) rotate(${tiltSkew * 2}deg)`,
                  }}
                  aria-hidden="true"
                />

                {/* Symmetrical Top Specular Curved Highlight */}
                <div 
                  className={`absolute top-[2px] inset-x-4 h-[1.5px] rounded-full bg-gradient-to-r from-transparent via-white to-transparent pointer-events-none transition-all duration-200 ${
                    isPressed ? 'scale-x-120 opacity-100 via-white h-[2px]' : 'opacity-65 scale-x-90'
                  }`} 
                  aria-hidden="true" 
                />

                {/* Liquid Convex Lens Reflection Glint */}
                <div
                  className="absolute top-1 left-3 right-3 h-3 rounded-full bg-gradient-to-b from-white/40 to-transparent blur-[1px] pointer-events-none"
                  style={{
                    transform: `skewX(${tiltSkew * 1.5}deg)`,
                    opacity: isPressed ? 0.9 : 0.5,
                  }}
                  aria-hidden="true"
                />

                {/* Bottom Caustic Light Lens */}
                <div 
                  className={`absolute bottom-[2px] inset-x-3.5 h-[2px] rounded-full bg-gradient-to-r from-transparent via-white/85 to-transparent pointer-events-none transition-all duration-200 ${
                    isPressed ? 'opacity-100' : 'opacity-50'
                  }`} 
                  style={{
                    transform: `translateX(${-dragVelocity * 5}px)`,
                  }}
                  aria-hidden="true"
                />

                {/* Ambient Liquid Glow Core */}
                <div
                  className={`absolute -bottom-1 inset-x-2 h-4 blur-[6px] rounded-full bg-gradient-to-r pointer-events-none transition-opacity duration-200 ${
                    isPressed ? 'opacity-90' : 'opacity-40'
                  } ${getThemeAccentGlow()}`}
                  style={{
                    transform: `translateX(${dragVelocity * 4}px)`,
                  }}
                  aria-hidden="true"
                />
              </div>
            </div>

            {/* TAB 1: HOME (Dynamic Lens Magnification / Unzoom) */}
            <button
              type="button"
              onClick={() => handleTabClick('home', 0)}
              className="flex-1 relative z-30 h-full flex flex-col items-center justify-center rounded-full outline-none group origin-center"
              style={{
                transform: `scale(${lensScale0}) translateY(${lensLift0}px)`,
                transition: isPressed ? 'none' : 'transform 260ms cubic-bezier(0.2, 1, 0.3, 1)',
              }}
              aria-label="Home Tab"
            >
              <div className="relative flex items-center justify-center">
                <Home
                  size={18}
                  strokeWidth={internalTab === 'home' ? 2.5 : 2}
                  className={`transition-all duration-300 ${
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
                className={`text-[9px] font-black tracking-wider mt-0.5 transition-all duration-300 ${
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

            {/* TAB 2: OWNER (Dynamic Lens Magnification / Unzoom) */}
            <button
              type="button"
              onClick={() => handleTabClick('owner', 1)}
              className="flex-1 relative z-30 h-full flex flex-col items-center justify-center rounded-full outline-none group origin-center"
              style={{
                transform: `scale(${lensScale1}) translateY(${lensLift1}px)`,
                transition: isPressed ? 'none' : 'transform 260ms cubic-bezier(0.2, 1, 0.3, 1)',
              }}
              aria-label="Owner Tab"
            >
              <div className="relative flex items-center justify-center w-5.5 h-5.5 rounded-full">
                <ImageWithFallback
                  src={ownerConfig.avatarUrl}
                  alt={ownerConfig.name}
                  fallbackText={ownerConfig.name}
                  className={`w-full h-full rounded-full object-cover transition-all duration-300 ${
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
                className={`text-[9px] font-black tracking-wider mt-0.5 transition-all duration-300 ${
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

            {/* TAB 3: PROFILE (Dynamic Lens Magnification / Unzoom) */}
            <button
              type="button"
              onClick={() => handleTabClick('profile', 2)}
              className="flex-1 relative z-30 h-full flex flex-col items-center justify-center rounded-full outline-none group origin-center"
              style={{
                transform: `scale(${lensScale2}) translateY(${lensLift2}px)`,
                transition: isPressed ? 'none' : 'transform 260ms cubic-bezier(0.2, 1, 0.3, 1)',
              }}
              aria-label="Profile Tab"
            >
              <div className="relative flex items-center justify-center">
                <UserIcon
                  size={18}
                  strokeWidth={internalTab === 'profile' ? 2.5 : 2}
                  className={`transition-all duration-300 ${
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
                className={`text-[9px] font-black tracking-wider mt-0.5 transition-all duration-300 ${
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
