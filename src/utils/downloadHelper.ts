export function isAndroidWebView(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    AndroidApp?: unknown;
    AndroidInterface?: unknown;
  };
  return Boolean(
    w.AndroidApp ||
      w.AndroidInterface ||
      (typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent))
  );
}

/**
 * Lightweight synchronous converter ONLY for small data URLs (< 2MB).
 * For anything larger, always use async `mediaSourceToBlob` / `fetch(dataUrl).blob()`
 * so Chromium decodes in C++ off the JS main thread without freezing or OOM.
 */
export function dataUrlToBlob(
  dataUrl: string,
  fallbackMimeType = 'application/octet-stream'
): Blob | null {
  if (!dataUrl || typeof window === 'undefined') return null;
  if (dataUrl.length > 3_000_000) return null;
  try {
    if (dataUrl.startsWith('data:')) {
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx !== -1) {
        const header = dataUrl.slice(0, commaIdx);
        const rawPayload = dataUrl.slice(commaIdx + 1);
        const mimeMatch = header.match(/data:([^;]+)/i);
        const mime = mimeMatch ? mimeMatch[1] : fallbackMimeType;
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
 * Decodes any data:, blob:, or http(s): media URL into a native Blob asynchronously
 * using the browser's C++ decoder (no UI freeze on 10MB–25MB files).
 */
export async function mediaSourceToBlob(
  src: string,
  fallbackMimeType = 'application/octet-stream'
): Promise<Blob | null> {
  if (!src) return null;
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.type && fallbackMimeType) {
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
  const timer = window.setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch(url, {
      method: 'HEAD',
      signal: controller.signal,
    });
    return res.ok;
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
 * - On Android WebView:
 *   1) If `directServerUrl` exists on server (verified via HEAD), navigates directly so zero MB enter JS RAM.
 *   2) Otherwise POSTs raw binary (`FormData` or `application/octet-stream`) to `/api/download-relay`
 *      and triggers Android DownloadManager with original filename + `Content-Disposition: attachment`.
 *   3) Avoids base64 inflation on files > 3MB so WebView never OOM-crashes on 10MB–25MB PDFs.
 * - On standard browsers: streams from `directServerUrl` or creates a zero-copy `blob:` URL `<a download>`.
 */
export async function downloadBlobForAndroidAndWeb(
  blob: Blob,
  fileName: string,
  options?: { directServerUrl?: string }
): Promise<void> {
  if (typeof window === 'undefined' || !blob) return;

  const rawName = (fileName || 'download').trim() || 'download';
  const mimeType = inferMimeFromFilename(rawName, blob.type);
  const safeName = ensureFilenameExtension(rawName, mimeType);
  const isPdf =
    mimeType === 'application/pdf' ||
    mimeType.toLowerCase().includes('pdf') ||
    safeName.toLowerCase().endsWith('.pdf');

  if (isAndroidWebView()) {
    // 1. Zero-copy direct server download when binary file is already on /api/chat-media/file
    if (options?.directServerUrl && navigator.onLine !== false) {
      const triggered = await triggerDirectServerDownload(
        options.directServerUrl,
        safeName
      );
      if (triggered) return;
    }

    try {
      let relayData: { id?: string; url?: string } | null = null;

      // 2. Direct raw octet-stream streaming POST (0 FormData boundary copy, 0 base64 bloat)
      if (navigator.onLine !== false) {
        try {
          const rawUrl = `/api/download-relay?name=${encodeURIComponent(safeName)}&mime=${encodeURIComponent(mimeType)}`;
          const rawRes = await fetch(rawUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: blob,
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
          formData.append('file', blob, safeName);
          formData.append('fileName', safeName);
          formData.append('mimeType', mimeType);

          const response = await fetch('/api/download-relay', {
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

      // 4. Tiny-file (<3MB) base64 JSON fallback only
      if (
        !relayData?.url &&
        navigator.onLine !== false &&
        blob.size <= 3 * 1024 * 1024
      ) {
        const base64DataUrl = await blobToDataUrl(blob);
        const jsonRes = await fetch('/api/download-relay', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            base64: base64DataUrl,
            fileName: safeName,
            mimeType,
          }),
        });
        if (jsonRes.ok) {
          relayData = (await jsonRes.json()) as { id?: string; url?: string };
        }
      }

      if (!relayData?.url) {
        throw new Error('Relay returned empty download URL');
      }

      const absoluteUrl = new URL(relayData.url, window.location.origin).href;
      window.location.href = absoluteUrl;
      return;
    } catch {
      // Offline / relay failed: use data:application/pdf ONLY for <= 6MB PDFs so WebView never OOMs
      if (blob.size <= 6 * 1024 * 1024) {
        if (isPdf) {
          try {
            let dataUrl = await blobToDataUrl(blob);
            if (!dataUrl.startsWith('data:application/pdf')) {
              const commaIdx = dataUrl.indexOf(',');
              const payload = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : '';
              dataUrl = `data:application/pdf;base64,${payload}`;
            }
            triggerAnchorDownload(dataUrl, safeName);
            return;
          } catch {
            // continue to blob fallback
          }
        } else if (blob.size <= 3 * 1024 * 1024) {
          try {
            const dataUrl = await blobToDataUrl(blob);
            if (dataUrl) {
              triggerAnchorDownload(dataUrl, safeName);
              return;
            }
          } catch {
            // continue to blob fallback
          }
        }
      }
    }
  }

  // Desktop / iOS / standard browser: prefer zero-copy server stream if alive, else quick object URL
  if (options?.directServerUrl && navigator.onLine !== false) {
    const streamed = await triggerDirectServerDownload(
      options.directServerUrl,
      safeName
    );
    if (streamed) return;
  }

  const blobUrl = URL.createObjectURL(blob);
  triggerAnchorDownload(blobUrl, safeName);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5_000);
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
