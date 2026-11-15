import { useState, useEffect, useMemo } from 'react';
import { NavBarMode } from '../types';

export function detectAndroidAppEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  const hasBridge = Boolean((window as unknown as { AndroidApp?: unknown }).AndroidApp);
  const isWv = typeof navigator !== 'undefined' && /;\s*wv\b/i.test(navigator.userAgent);
  const isStandalone =
    typeof window.matchMedia === 'function' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches);
  const hasClass =
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('android-app');
  return hasBridge || isWv || isStandalone || hasClass;
}

export function getNavigationSafeBottomOffset(
  isAndroidApp: boolean,
  navBarMode: NavBarMode = 'auto',
  safeAreaBottomPx = 0
): string {
  // Explicit user clearance preference works identically in BOTH browser and full-screen app
  if (navBarMode === 'island-swipe') {
    return 'calc(max(env(safe-area-inset-bottom, 0px), 14px) + 6px)';
  }

  if (navBarMode === 'three-button') {
    return 'calc(max(env(safe-area-inset-bottom, 0px), 48px) + 8px)';
  }

  // Auto mode: identical math for Navigation Capsule & Chat Input across Browser and App
  if (safeAreaBottomPx >= 36) {
    return 'calc(env(safe-area-inset-bottom, 48px) + 8px)';
  }

  if (isAndroidApp && typeof window !== 'undefined') {
    const availDiff = window.screen.height - window.screen.availHeight;
    if (availDiff >= 40 && availDiff <= 72) {
      return 'calc(max(env(safe-area-inset-bottom, 0px), 48px) + 8px)';
    }
  }

  if (isAndroidApp) {
    return 'calc(max(env(safe-area-inset-bottom, 0px), 14px) + 6px)';
  }

  return 'calc(env(safe-area-inset-bottom, 0px) + 10px)';
}

export function useSafeAreaOffsets(navBarMode: NavBarMode = 'auto') {
  const [isAndroidApp] = useState<boolean>(() => detectAndroidAppEnvironment());
  const [insets, setInsets] = useState<{ top: number; bottom: number }>({
    top: 0,
    bottom: 0,
  });

  useEffect(() => {
    const measureInsets = () => {
      if (typeof window === 'undefined' || typeof document === 'undefined') return;
      const topProbe = document.createElement('div');
      topProbe.style.cssText =
        'position:fixed;top:0;left:0;height:env(safe-area-inset-top, 0px);visibility:hidden;pointer-events:none;z-index:-999;';
      const bottomProbe = document.createElement('div');
      bottomProbe.style.cssText =
        'position:fixed;bottom:0;left:0;height:env(safe-area-inset-bottom, 0px);visibility:hidden;pointer-events:none;z-index:-999;';
      document.documentElement.appendChild(topProbe);
      document.documentElement.appendChild(bottomProbe);

      const topVal =
        topProbe.offsetHeight || parseFloat(window.getComputedStyle(topProbe).height) || 0;
      const bottomVal =
        bottomProbe.offsetHeight || parseFloat(window.getComputedStyle(bottomProbe).height) || 0;

      document.documentElement.removeChild(topProbe);
      document.documentElement.removeChild(bottomProbe);
      setInsets({ top: topVal, bottom: bottomVal });
    };

    measureInsets();
    window.addEventListener('resize', measureInsets, { passive: true });
    window.addEventListener('orientationchange', measureInsets, { passive: true });
    return () => {
      window.removeEventListener('resize', measureInsets);
      window.removeEventListener('orientationchange', measureInsets);
    };
  }, []);

  const topSafePadding = useMemo(() => {
    const isMobileViewport =
      typeof window !== 'undefined' &&
      (window.innerWidth < 768 ||
        (typeof window.matchMedia === 'function' &&
          window.matchMedia('(pointer: coarse)').matches));
    if (isAndroidApp || isMobileViewport || insets.top > 0) {
      return 'calc(max(env(safe-area-inset-top, 0px), 30px) + 10px)';
    }
    return 'calc(env(safe-area-inset-top, 0px) + 12px)';
  }, [isAndroidApp, insets.top]);

  const bottomSafeOffset = useMemo(
    () => getNavigationSafeBottomOffset(isAndroidApp, navBarMode, insets.bottom),
    [isAndroidApp, navBarMode, insets.bottom]
  );

  return {
    isAndroidApp,
    insets,
    topSafePadding,
    bottomSafeOffset,
  };
}

export interface VisualViewportKeyboardState {
  isKeyboardOpen: boolean;
  keyboardInsetBottom: number;
  visibleHeight: number;
  offsetTop: number;
}

export function useVisualViewportKeyboard(enabled = true): VisualViewportKeyboardState {
  const [state, setState] = useState<VisualViewportKeyboardState>(() => {
    const h =
      typeof window !== 'undefined'
        ? Math.round(window.visualViewport?.height || window.innerHeight || 0)
        : 0;
    return {
      isKeyboardOpen: false,
      keyboardInsetBottom: 0,
      visibleHeight: h,
      offsetTop: 0,
    };
  });

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    let baseHeight = Math.round(window.visualViewport?.height || window.innerHeight || 0);
    const timers: number[] = [];

    const clearTimers = () => {
      while (timers.length > 0) {
        const id = timers.pop();
        if (id !== undefined) window.clearTimeout(id);
      }
    };

    const sync = () => {
      const vv = window.visualViewport;
      const layoutH = window.innerHeight || document.documentElement.clientHeight || 0;
      const vvH = vv ? Math.round(vv.height) : layoutH;
      const vvOffsetTop = vv ? Math.max(0, Math.round(vv.offsetTop)) : 0;

      if (vvH > baseHeight) baseHeight = vvH;
      if (layoutH > baseHeight) baseHeight = layoutH;

      const refMax = Math.max(baseHeight, layoutH);
      const shrink = Math.max(0, refMax - vvH);
      const overlapBottom = Math.max(0, Math.round(layoutH - vvH - vvOffsetTop));
      const activeTag = document.activeElement?.tagName;
      const isFieldFocused =
        activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';

      const kbOpen =
        overlapBottom > 70 || shrink > 110 || (isFieldFocused && (overlapBottom > 24 || shrink > 60));

      if (!kbOpen && vvH >= layoutH - 20) {
        baseHeight = Math.max(vvH, layoutH);
      }

      const insetBottom = kbOpen ? Math.max(overlapBottom, shrink > overlapBottom ? 0 : overlapBottom) : 0;

      setState((prev) => {
        if (
          prev.isKeyboardOpen === kbOpen &&
          prev.keyboardInsetBottom === insetBottom &&
          prev.visibleHeight === vvH &&
          prev.offsetTop === vvOffsetTop
        ) {
          return prev;
        }
        return {
          isKeyboardOpen: kbOpen,
          keyboardInsetBottom: insetBottom,
          visibleHeight: vvH,
          offsetTop: vvOffsetTop,
        };
      });
    };

    const scheduleBurst = () => {
      clearTimers();
      sync();
      [50, 150, 300, 480].forEach((ms) => {
        timers.push(window.setTimeout(sync, ms));
      });
    };

    sync();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', sync);
    vv?.addEventListener('scroll', sync);
    window.addEventListener('resize', sync, { passive: true });
    window.addEventListener('focusin', scheduleBurst, { passive: true });
    window.addEventListener('focusout', scheduleBurst, { passive: true });

    return () => {
      clearTimers();
      vv?.removeEventListener('resize', sync);
      vv?.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
      window.removeEventListener('focusin', scheduleBurst);
      window.removeEventListener('focusout', scheduleBurst);
    };
  }, [enabled]);

  return state;
}

export function scrollFocusedFieldIntoView(el: HTMLElement | null) {
  if (!el || typeof window === 'undefined') return;
  const run = () => {
    try {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    } catch {
      try {
        el.scrollIntoView(true);
      } catch {
        // ignore
      }
    }
  };
  window.requestAnimationFrame(run);
  window.setTimeout(run, 140);
  window.setTimeout(run, 320);
}

