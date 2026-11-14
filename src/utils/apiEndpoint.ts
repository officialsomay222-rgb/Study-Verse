/**
 * Resolves backend API URLs cleanly across Cloud Run, localhost, Vercel (/api), and optional VITE_BACKEND_ORIGIN overrides.
 */
const EXPLICIT_BACKEND_ORIGIN: string = (
  ((import.meta as any).env?.VITE_BACKEND_ORIGIN as string | undefined) || ''
)
  .trim()
  .replace(/\/+$/, '');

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
  return Boolean(EXPLICIT_BACKEND_ORIGIN);
}

export function apiUrl(path: string): string {
  if (!path) return path;
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (EXPLICIT_BACKEND_ORIGIN && isExternalStaticHost()) {
    return `${EXPLICIT_BACKEND_ORIGIN}${normalizedPath}`;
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
    if (
      EXPLICIT_BACKEND_ORIGIN &&
      !primaryUrl.startsWith('http') &&
      ct.includes('text/html') &&
      path.startsWith('/api/')
    ) {
      const normalizedPath = path.startsWith('/') ? path : `/${path}`;
      return fetch(`${EXPLICIT_BACKEND_ORIGIN}${normalizedPath}`, init);
    }
    return res;
  } catch (err) {
    if (
      EXPLICIT_BACKEND_ORIGIN &&
      !primaryUrl.startsWith('http') &&
      path.startsWith('/api/')
    ) {
      const normalizedPath = path.startsWith('/') ? path : `/${path}`;
      return fetch(`${EXPLICIT_BACKEND_ORIGIN}${normalizedPath}`, init);
    }
    throw err;
  }
}
