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

export function dataUrlToBlob(
  dataUrl: string,
  fallbackMimeType = 'application/octet-stream'
): Blob | null {
  if (!dataUrl || typeof window === 'undefined') return null;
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

export async function mediaSourceToBlob(
  src: string,
  fallbackMimeType = 'application/octet-stream'
): Promise<Blob | null> {
  if (!src) return null;
  if (src.startsWith('data:')) {
    return dataUrlToBlob(src, fallbackMimeType);
  }
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.type && fallbackMimeType) {
      return new Blob([blob], { type: fallbackMimeType });
    }
    return blob;
  } catch {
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

/**
 * Universal download helper for Android WebView & Web browsers:
 * - On Android WebView: POSTs the Blob to `/api/download-relay` to get an HTTP(S) URL
 *   with `Content-Disposition: attachment` so Android DownloadManager saves images/PDFs/files
 *   directly to Gallery / Downloads without leaving the current page.
 * - If relay fails while offline for PDFs: converts Blob via FileReader.readAsDataURL(blob)
 *   into a `data:application/pdf;base64,...` link so the Android built-in PDF viewer opens it.
 * - On standard browsers: creates a blob: URL and triggers `<a download>`.
 */
export async function downloadBlobForAndroidAndWeb(
  blob: Blob,
  fileName: string
): Promise<void> {
  if (typeof window === 'undefined' || !blob) return;

  const safeName = (fileName || 'download').trim() || 'download';
  const mimeType = inferMimeFromFilename(safeName, blob.type);
  const isPdf =
    mimeType === 'application/pdf' ||
    mimeType.toLowerCase().includes('pdf') ||
    safeName.toLowerCase().endsWith('.pdf');

  if (isAndroidWebView()) {
    try {
      const formData = new FormData();
      formData.append('file', blob, safeName);
      formData.append('fileName', safeName);
      formData.append('mimeType', mimeType);

      let relayData: { id?: string; url?: string } | null = null;
      try {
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

      // Secondary JSON base64 relay attempt if FormData upload was blocked in WebView
      if (!relayData?.url && navigator.onLine !== false) {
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
      // Relay failed (e.g. offline): PDF falls back to data:application/pdf;base64,...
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
      } else {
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

  // Desktop / iOS / standard browser fallback
  const blobUrl = URL.createObjectURL(blob);
  triggerAnchorDownload(blobUrl, safeName);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 20_000);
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
