/**
 * Resolves backend API URLs so the app works identically whether hosted on:
 * - AI Studio / Cloud Run (`*.run.app` or `localhost`) -> uses local `/api/...`
 * - Vercel (`*.vercel.app`) or custom static domains -> automatically routes `/api/...`
 *   to the live Cloud Run backend with CORS enabled.
 */
const CLOUD_BACKEND_ORIGIN =
  (import.meta as any).env?.VITE_BACKEND_ORIGIN ||
  'https://ais-pre-b4ysq2gykucrm7cdwufagp-34023906976.asia-southeast1.run.app';

export function isExternalStaticHost(): boolean {
  if (typeof window === 'undefined' || !window.location) return false;
  const host = (window.location.hostname || '').toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.endsWith('.run.app')
  ) {
    return false;
  }
  return true;
}

export function apiUrl(path: string): string {
  if (!path) return path;
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (isExternalStaticHost()) {
    return `${CLOUD_BACKEND_ORIGIN}${normalizedPath}`;
  }
  return normalizedPath;
}

export async function apiFetch(
  path: string,
  init?: RequestInit
): Promise<Response> {
  const primaryUrl = apiUrl(path);
  try {
    const res = await fetch(primaryUrl, init);
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    // If hosted on a custom domain where local `/api/...` returned an SPA HTML rewrite, retry against CLOUD_BACKEND_ORIGIN
    if (
      !primaryUrl.startsWith('http') &&
      ct.includes('text/html') &&
      path.startsWith('/api/')
    ) {
      const normalizedPath = path.startsWith('/') ? path : `/${path}`;
      return fetch(`${CLOUD_BACKEND_ORIGIN}${normalizedPath}`, init);
    }
    return res;
  } catch (err) {
    if (!primaryUrl.startsWith('http') && path.startsWith('/api/')) {
      const normalizedPath = path.startsWith('/') ? path : `/${path}`;
      return fetch(`${CLOUD_BACKEND_ORIGIN}${normalizedPath}`, init);
    }
    throw err;
  }
}
