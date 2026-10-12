/**
 * Dynamic Cache Utility for Ultra-Fast Loading & Zero-Reload UX
 * Ensures that once an asset, tab, image, or config has landed,
 * it never reloads or flickers again.
 */

// In-memory set of landed resource keys (tabs, images, data, audio)
const landedKeysSet = new Set<string>();

// Dynamic in-memory LRU / Map for loaded assets
const inMemoryCache = new Map<string, { data: any; timestamp: number }>();

// LocalStorage prefix for persistent dynamic cache
const CACHE_PREFIX = 'dynamic_cache_v2_';

/**
 * Check if a resource/tab/component has already landed (loaded once)
 */
export function hasLanded(key: string): boolean {
  if (landedKeysSet.has(key)) return true;
  try {
    const stored = sessionStorage.getItem(`${CACHE_PREFIX}landed_${key}`);
    if (stored === 'true') {
      landedKeysSet.add(key);
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

/**
 * Mark a resource/tab/component as landed so it renders instantly next time
 */
export function markLanded(key: string): void {
  landedKeysSet.add(key);
  try {
    sessionStorage.setItem(`${CACHE_PREFIX}landed_${key}`, 'true');
  } catch {
    // ignore
  }
}

/**
 * Check if an image URL has already been loaded and cached in browser memory
 */
export function isImageCached(src: string): boolean {
  if (!src) return true;
  return landedKeysSet.has(`img_${src}`);
}

/**
 * Mark an image URL as cached
 */
export function markImageCached(src: string): void {
  if (!src) return;
  landedKeysSet.add(`img_${src}`);
}

/**
 * Preload and cache an image into browser memory cache
 */
export function preloadAndCacheImage(src: string): Promise<boolean> {
  if (!src || isImageCached(src)) {
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.src = src;
    img.onload = () => {
      markImageCached(src);
      resolve(true);
    };
    img.onerror = () => {
      resolve(false);
    };
  });
}

/**
 * Generic dynamic cache store with timestamp
 */
export function cacheData<T>(key: string, data: T): void {
  const payload = { data, timestamp: Date.now() };
  inMemoryCache.set(key, payload);
  try {
    localStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Generic dynamic cache retrieve
 */
export function getCachedData<T>(key: string, maxAgeMs = 1000 * 60 * 60 * 24): T | null {
  // Check memory cache first (instant 0ms)
  const mem = inMemoryCache.get(key);
  if (mem && (Date.now() - mem.timestamp < maxAgeMs)) {
    return mem.data as T;
  }

  // Check localStorage
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && (Date.now() - parsed.timestamp < maxAgeMs)) {
        inMemoryCache.set(key, parsed);
        return parsed.data as T;
      }
    }
  } catch {
    // ignore
  }

  return null;
}
