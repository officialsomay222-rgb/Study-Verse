import { apiUrl, apiFetch } from './apiEndpoint';

export function isAndroidWebView(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    AndroidApp?: unknown;
    AndroidInterface?: unknown;
  };
  if (w.AndroidApp || w.AndroidInterface) return true;
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Android/i.test(ua);
}

/**
 * Synchronous base64/dataURL decoder into a binary Blob.
 * Used as a fallback when `fetch(dataUrl)` is restricted in WebViews.
 */
export function dataUrlToBlob(
  dataUrl: string,
  fallbackMimeType = 'application/octet-stream'
): Blob | null {
  if (!dataUrl || typeof window === 'undefined') return null;
  if (dataUrl.length > 16_000_000) return null;
  try {
    if (dataUrl.startsWith('data:')) {
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx !== -1) {
        const header = dataUrl.slice(0, commaIdx);
        const rawPayload = dataUrl.slice(commaIdx + 1).replace(/\s+/g, '');
        const mimeMatch = header.match(/data:([^;]+)/i);
        const mime =
          mimeMatch && mimeMatch[1] && mimeMatch[1] !== 'application/octet-stream'
            ? mimeMatch[1]
            : fallbackMimeType;
        if (/;base64/i.test(header)) {
          const binary = window.atob(rawPayload);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
          }
          return new Blob([bytes], { type: mime });
        }
        return new Blob([decodeURIComponent(rawPayload)], { type: mime });
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Decodes any data:, blob:, or http(s): media URL into a native Blob asynchronously.
 */
export async function mediaSourceToBlob(
  src: string,
  fallbackMimeType = 'application/octet-stream'
): Promise<Blob | null> {
  if (!src) return null;
  if (src.startsWith('data:')) {
    // Decode data: URLs directly in memory to avoid WebView fetch(data:) truncation
    const direct = dataUrlToBlob(src, fallbackMimeType);
    if (direct && direct.size > 0) return direct;
  }
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (
      (!blob.type || blob.type === 'application/octet-stream') &&
      fallbackMimeType &&
      fallbackMimeType !== 'application/octet-stream'
    ) {
      return new Blob([blob], { type: fallbackMimeType });
    }
    return blob;
  } catch {
    if (src.startsWith('data:')) {
      return dataUrlToBlob(src, fallbackMimeType);
    }
    return null;
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('FileReader failed'));
    reader.readAsDataURL(blob);
  });
}

function triggerAnchorDownload(href: string, fileName: string): void {
  const link = document.createElement('a');
  link.href = href;
  link.download = fileName || 'download';
  link.setAttribute('data-bypass-android-relay', 'true');
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function inferMimeFromFilename(fileName: string, blobType: string): string {
  const cleanType = (blobType || '').trim();
  if (cleanType && cleanType !== 'application/octet-stream') return cleanType;
  const ext = (fileName.split('.').pop() || '').toLowerCase();
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'mp4') return 'video/mp4';
  if (ext === 'mp3') return 'audio/mpeg';
  if (ext === 'json') return 'application/json';
  if (ext === 'txt') return 'text/plain';
  return cleanType || 'application/octet-stream';
}

function ensureFilenameExtension(fileName: string, mimeType: string): string {
  const clean = (fileName || '').trim() || 'download';
  const lastDot = clean.lastIndexOf('.');
  if (lastDot > 0 && lastDot < clean.length - 1) {
    return clean;
  }
  const m = mimeType.toLowerCase();
  if (m.includes('pdf')) return `${clean}.pdf`;
  if (m === 'image/png') return `${clean}.png`;
  if (m === 'image/jpeg' || m === 'image/jpg') return `${clean}.jpg`;
  if (m === 'image/webp') return `${clean}.webp`;
  if (m === 'image/gif') return `${clean}.gif`;
  if (m.startsWith('image/')) return `${clean}.png`;
  if (m === 'video/mp4') return `${clean}.mp4`;
  if (m.startsWith('video/')) return `${clean}.mp4`;
  if (m === 'audio/mpeg') return `${clean}.mp3`;
  if (m.startsWith('audio/')) return `${clean}.mp3`;
  if (m === 'application/json') return `${clean}.json`;
  if (m.startsWith('text/plain')) return `${clean}.txt`;
  return clean;
}

export async function isServerUrlReachable(url: string): Promise<boolean> {
  if (!url || typeof window === 'undefined') return false;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 2200);
  try {
    const res = await fetch(url, {
      method: 'HEAD',
      signal: controller.signal,
    });
    if (!res.ok) return false;
    const len = res.headers.get('content-length');
    if (len !== null && Number(len) <= 0) return false;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('application/json') && !url.toLowerCase().includes('.json')) {
      return false;
    }
    if (ct.includes('text/html') && !url.toLowerCase().includes('.htm')) {
      return false;
    }
    return true;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function triggerDirectServerDownload(
  serverUrl: string,
  fileName: string
): Promise<boolean> {
  if (!serverUrl || typeof window === 'undefined') return false;
  const ok = await isServerUrlReachable(serverUrl);
  if (!ok) return false;
  const abs = new URL(serverUrl, window.location.origin).href;
  if (isAndroidWebView()) {
    window.location.href = abs;
  } else {
    triggerAnchorDownload(abs, fileName || 'download');
  }
  return true;
}

/**
 * Universal download helper for Android WebView & Web browsers:
 * - On standard browsers (Desktop, iOS, Chrome on Android):
 *   Uses a zero-copy `blob:` URL `<a download>` directly from memory (0 extra network bytes, 0 latency, 0 corruption!).
 * - On embedded Android WebView APKs (`; wv)`):
 *   Streams via `/api/download-relay` (verified via HEAD before navigation) or `data:` URL fallback.
 */
export async function downloadBlobForAndroidAndWeb(
  blob: Blob,
  fileName: string,
  options?: { directServerUrl?: string }
): Promise<void> {
  if (typeof window === 'undefined' || !blob || blob.size <= 0) return;

  const rawName = (fileName || 'download').trim() || 'download';
  const mimeType = inferMimeFromFilename(rawName, blob.type);
  const safeName = ensureFilenameExtension(rawName, mimeType);
  const typedBlob =
    blob.type === mimeType ? blob : new Blob([blob], { type: mimeType });
  const isPdf =
    mimeType === 'application/pdf' ||
    mimeType.toLowerCase().includes('pdf') ||
    safeName.toLowerCase().endsWith('.pdf');

  if (isAndroidWebView()) {
    // 1. Zero-copy direct server download when binary file is verified alive on /api/chat-media/file
    if (options?.directServerUrl && navigator.onLine !== false) {
      const triggered = await triggerDirectServerDownload(
        options.directServerUrl,
        safeName
      );
      if (triggered) return;
    }

    try {
      let relayData: { id?: string; url?: string } | null = null;

      // 2. Direct raw octet-stream streaming POST
      if (navigator.onLine !== false) {
        try {
          const rawUrl = `/api/download-relay?name=${encodeURIComponent(safeName)}&mime=${encodeURIComponent(mimeType)}`;
          const rawRes = await apiFetch(rawUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: typedBlob,
          });
          if (rawRes.ok) {
            relayData = (await rawRes.json()) as { id?: string; url?: string };
          }
        } catch {
          relayData = null;
        }
      }

      // 3. Multipart FormData fallback
      if (!relayData?.url && navigator.onLine !== false) {
        try {
          const formData = new FormData();
          formData.append('file', typedBlob, safeName);
          formData.append('fileName', safeName);
          formData.append('mimeType', mimeType);

          const response = await apiFetch('/api/download-relay', {
            method: 'POST',
            body: formData,
          });
          if (response.ok) {
            relayData = (await response.json()) as { id?: string; url?: string };
          }
        } catch {
          relayData = null;
        }
      }

      if (relayData?.url) {
        const absoluteUrl = new URL(apiUrl(relayData.url), window.location.origin).href;
        // Verify relay file is reachable on the serving instance before navigating WebView
        const reachable = await isServerUrlReachable(absoluteUrl);
        if (reachable) {
          window.location.href = absoluteUrl;
          return;
        }
      }
    } catch {
      // Fall through to dataUrl / blobUrl below
    }

    // Embedded WebView fallback when serverless /tmp isn't shared across instances
    if (typedBlob.size <= 6 * 1024 * 1024) {
      try {
        let dataUrl = await blobToDataUrl(typedBlob);
        if (isPdf && !dataUrl.startsWith('data:application/pdf')) {
          const commaIdx = dataUrl.indexOf(',');
          const payload = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : '';
          dataUrl = `data:application/pdf;base64,${payload}`;
        }
        if (dataUrl) {
          triggerAnchorDownload(dataUrl, safeName);
          return;
        }
      } catch {
        // continue to blob fallback
      }
    }
  }

  // Standard browsers (Chrome on Android, iOS Safari, Desktop): download directly from in-memory Blob (0 network bytes!)
  const blobUrl = URL.createObjectURL(typedBlob);
  triggerAnchorDownload(blobUrl, safeName);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000);
}

/**
 * Intercepts any `<a download>` click whose `href` starts with `blob:`
 * and routes it through `downloadBlobForAndroidAndWeb`.
 */
export function installAndroidBlobDownloadInterceptor(): () => void {
  if (typeof document === 'undefined') return () => {};

  const handleDocumentClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement | null;
    const anchor = target?.closest?.('a') as HTMLAnchorElement | null;
    if (!anchor) return;
    if (!anchor.hasAttribute('download')) return;
    if (anchor.getAttribute('data-bypass-android-relay') === 'true') return;

    const href = anchor.getAttribute('href') || anchor.href || '';
    if (!href.startsWith('blob:')) return;

    if (!isAndroidWebView()) return;

    event.preventDefault();
    event.stopPropagation();

    const fileName = anchor.getAttribute('download') || 'download';
    void (async () => {
      try {
        const res = await fetch(href);
        const blob = await res.blob();
        await downloadBlobForAndroidAndWeb(blob, fileName);
      } catch {
        // ignore expired blob link click
      }
    })();
  };

  document.addEventListener('click', handleDocumentClick, { capture: true });
  return () => {
    document.removeEventListener('click', handleDocumentClick, { capture: true });
  };
}
