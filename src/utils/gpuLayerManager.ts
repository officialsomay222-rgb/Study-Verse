import { useEffect } from 'react';

/**
 * GPU Layer Cleanup & Management Utility
 * Ensures that GPU compositing layers ('will-change: transform') are only allocated
 * during active motion and are immediately released ('willChange = auto') when:
 * 1. The component unmounts
 * 2. Low-end device mode is active
 * 3. User stops interaction / motion settles
 * 
 * This completely avoids GPU VRAM memory leaks and browser compositor thrashing
 * on low-end mobile devices (2GB-3GB RAM / Mali/Adreno GPUs).
 */

export function releaseGpuLayers(
  target?: HTMLElement | (HTMLElement | null)[] | string | null
): void {
  try {
    let elements: (HTMLElement | Element)[] = [];

    if (!target) {
      // Find all parallax and GPU layer elements in document
      elements = Array.from(
        document.querySelectorAll(
          '.parallax-float-hero, .parallax-float-card, .parallax-float-card-alt, .parallax-float-badge, .liquid-gpu-layer, [data-gpu-layer]'
        )
      );
    } else if (typeof target === 'string') {
      elements = Array.from(document.querySelectorAll(target));
    } else if (Array.isArray(target)) {
      elements = target.filter((el): el is HTMLElement => Boolean(el));
    } else if (target instanceof HTMLElement) {
      elements = [target];
    }

    elements.forEach((el) => {
      if (el instanceof HTMLElement) {
        el.style.willChange = 'auto';
      }
    });
  } catch {
    // ignore
  }
}

export function activateGpuLayers(
  target?: HTMLElement | (HTMLElement | null)[] | string | null
): void {
  try {
    let elements: (HTMLElement | Element)[] = [];

    if (!target) {
      elements = Array.from(
        document.querySelectorAll(
          '.parallax-float-hero, .parallax-float-card, .parallax-float-card-alt, [data-gpu-layer]'
        )
      );
    } else if (typeof target === 'string') {
      elements = Array.from(document.querySelectorAll(target));
    } else if (Array.isArray(target)) {
      elements = target.filter((el): el is HTMLElement => Boolean(el));
    } else if (target instanceof HTMLElement) {
      elements = [target];
    }

    elements.forEach((el) => {
      if (el instanceof HTMLElement) {
        el.style.willChange = 'transform';
      }
    });
  } catch {
    // ignore
  }
}

/**
 * React Hook for Parallax & Motion GPU Layer Cleanup
 * Automatically activates GPU layers when animation is running, and
 * guarantees cleanup on unmount or when disabled.
 */
export function useParallaxGpuCleanup(
  selectorOrRef?: string | React.RefObject<HTMLElement | null>,
  isActive: boolean = true
): void {
  useEffect(() => {
    if (!isActive) {
      releaseGpuLayers(typeof selectorOrRef === 'string' ? selectorOrRef : selectorOrRef?.current);
      return;
    }

    // Allocate GPU layer only when actively moving
    activateGpuLayers(typeof selectorOrRef === 'string' ? selectorOrRef : selectorOrRef?.current);

    // Guaranteed unmount cleanup: release GPU memory textures immediately
    return () => {
      releaseGpuLayers(typeof selectorOrRef === 'string' ? selectorOrRef : selectorOrRef?.current);
    };
  }, [isActive, selectorOrRef]);
}
