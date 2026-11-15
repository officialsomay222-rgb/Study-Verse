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
        if (!rawPayload) return null;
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
    const direct = dataUrlToBlob(src, fallbackMimeType);
    if (direct && direct.size > 0) return direct;
  }
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html')) return null;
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
  link.rel = 'noopener noreferrer';
  link.setAttribute('data-bypass-android-relay', 'true');
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  // Defer anchor removal so mobile browsers & Android WebViews never abort the click dispatch
  window.setTimeout(() => {
    if (link.parentNode) {
      link.parentNode.removeChild(link);
    }
  }, 1800);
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
  if (ext === 'bmp') return 'image/bmp';
  if (ext === 'json') return 'application/json';
  if (ext === 'txt') return 'text/plain';
  return cleanType || 'application/octet-stream';
}

function ensureFilenameExtension(fileName: string, mimeType: string): string {
  const clean = (fileName || '').trim().replace(/[\\/:*?"<>|]/g, '_') || 'download';
  const m = mimeType.toLowerCase();
  const lastDot = clean.lastIndexOf('.');
  const base = lastDot > 0 ? clean.slice(0, lastDot) : clean;
  const existingExt = lastDot > 0 ? clean.slice(lastDot + 1).toLowerCase() : '';

  // Ensure image extension matches real MIME so Android Gallery / MediaStore indexes it cleanly
  if (m === 'image/jpeg' || m === 'image/jpg') {
    if (existingExt === 'jpg' || existingExt === 'jpeg') return clean;
    return `${base}.jpg`;
  }
  if (m === 'image/png') {
    return existingExt === 'png' ? clean : `${base}.png`;
  }
  if (m === 'image/webp') {
    return existingExt === 'webp' ? clean : `${base}.webp`;
  }
  if (m === 'image/gif') {
    return existingExt === 'gif' ? clean : `${base}.gif`;
  }
  if (m.includes('pdf')) {
    return existingExt === 'pdf' ? clean : `${base}.pdf`;
  }

  if (lastDot > 0 && lastDot < clean.length - 1) {
    return clean;
  }
  if (m.startsWith('image/')) return `${clean}.jpg`;
  if (m === 'application/json') return `${clean}.json`;
  if (m.startsWith('text/plain')) return `${clean}.txt`;
  return clean;
}

function tryNativeAndroidBridgeDownload(
  dataUrl: string,
  safeName: string,
  mimeType: string
): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    AndroidApp?: Record<string, unknown>;
    AndroidInterface?: Record<string, unknown>;
  };
  const bridges = [w.AndroidApp, w.AndroidInterface];
  const base64Only = dataUrl.includes(',') ? dataUrl.split(',')[1] || '' : dataUrl;

  for (const bridge of bridges) {
    if (!bridge || typeof bridge !== 'object') continue;
    try {
      if (typeof bridge.saveFile === 'function') {
        (bridge.saveFile as (a: string, b: string, c: string) => void)(
          dataUrl,
          safeName,
          mimeType
        );
        return true;
      }
      if (typeof bridge.downloadBase64 === 'function') {
        (bridge.downloadBase64 as (a: string, b: string, c: string) => void)(
          base64Only,
          safeName,
          mimeType
        );
        return true;
      }
      if (typeof bridge.saveImage === 'function' && mimeType.startsWith('image/')) {
        (bridge.saveImage as (a: string, b: string) => void)(dataUrl, safeName);
        return true;
      }
      if (typeof bridge.downloadFile === 'function') {
        (bridge.downloadFile as (a: string, b: string, c: string) => void)(
          dataUrl,
          safeName,
          mimeType
        );
        return true;
      }
    } catch {
      // fall through to browser download
    }
  }
  return false;
}

export function canShareMediaFiles(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false;
  }
  if (typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    const probe = new File(['x'], 'probe.jpg', { type: 'image/jpeg' });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export async function shareBlobViaSystemSheet(
  blob: Blob,
  fileName: string
): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.share !== 'function' ||
    !blob ||
    blob.size <= 0
  ) {
    return 'unsupported';
  }
  const rawName = (fileName || 'attachment').trim() || 'attachment';
  const mimeType = inferMimeFromFilename(rawName, blob.type);
  const safeName = ensureFilenameExtension(rawName, mimeType);
  const file = new File([blob], safeName, { type: mimeType });

  try {
    if (
      typeof navigator.canShare === 'function' &&
      !navigator.canShare({ files: [file] })
    ) {
      return 'unsupported';
    }
    await navigator.share({
      files: [file],
      title: safeName,
    });
    return 'shared';
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'unsupported';
  }
}

async function postBlobToDownloadRelay(
  blob: Blob,
  fileName: string,
  mimeType: string,
  inlineDataUrl?: string
): Promise<string | null> {
  // 1. Primary FormData POST to /api/download-relay
  try {
    const formData = new FormData();
    formData.append('file', blob, fileName);
    formData.append('fileName', fileName);
    formData.append('mimeType', mimeType);

    const res = await fetch('/api/download-relay', {
      method: 'POST',
      body: formData,
    });
    if (res.ok) {
      const data = (await res.json()) as { url?: string };
      if (data && typeof data.url === 'string' && data.url.trim().length > 0) {
        return data.url.trim();
      }
    }
  } catch {
    // try JSON fallback if FormData failed on WebView
  }

  // 2. Fallback JSON POST ({ base64, fileName, mimeType }) to /api/download-relay
  try {
    const dataUrl =
      inlineDataUrl && inlineDataUrl.startsWith('data:')
        ? inlineDataUrl
        : await blobToDataUrl(blob);
    if (dataUrl && dataUrl.length > 0) {
      const res = await fetch('/api/download-relay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base64: dataUrl,
          fileName,
          mimeType,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { url?: string };
        if (data && typeof data.url === 'string' && data.url.trim().length > 0) {
          return data.url.trim();
        }
      }
    }
  } catch {
    // offline or relay unreachable
  }

  return null;
}

/**
 * Universal helper for downloading images, PDFs, or files on both Desktop/Web and Android WebView:
 * - On Android / Android WebView: POSTs to `/api/download-relay` and navigates to the absolute
 *   HTTPS URL so Android's native `DownloadManager` saves the file straight to the Gallery / Downloads folder
 *   without leaving the current page. Falls back offline to `data:application/pdf;base64,...` (for PDFs)
 *   or native bridge / share / anchor fallbacks.
 * - On Desktop/iOS Web: Triggers instant `<a download>` via `URL.createObjectURL`.
 */
export async function downloadBlobForAndroidAndWeb(
  blob: Blob,
  fileName: string,
  options?: { directServerUrl?: string; inlineDataUrl?: string }
): Promise<boolean> {
  if (typeof window === 'undefined' || !blob || blob.size <= 0) return false;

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
    // 1. Relay through /api/download-relay so Android native DownloadManager downloads cleanly over HTTPS
    const relayUrl = await postBlobToDownloadRelay(
      typedBlob,
      safeName,
      mimeType,
      options?.inlineDataUrl
    );
    if (relayUrl) {
      const absoluteHttpsUrl = new URL(relayUrl, window.location.origin).href;
      window.location.href = absoluteHttpsUrl;
      return true;
    }

    // 2. Offline / relay-failed fallbacks on Android WebView
    try {
      let dataUrl =
        options?.inlineDataUrl && options.inlineDataUrl.startsWith('data:')
          ? options.inlineDataUrl
          : await blobToDataUrl(typedBlob);
      if (isPdf && !dataUrl.startsWith('data:application/pdf')) {
        const commaIdx = dataUrl.indexOf(',');
        const payload = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : '';
        if (payload) {
          dataUrl = `data:application/pdf;base64,${payload}`;
        }
      }
      if (dataUrl && dataUrl !== 'data:,') {
        if (tryNativeAndroidBridgeDownload(dataUrl, safeName, mimeType)) {
          return true;
        }
        if (isPdf || typedBlob.size <= 4 * 1024 * 1024) {
          triggerAnchorDownload(dataUrl, safeName);
          return true;
        }
      }
    } catch {
      // fall through to Web Share / blob URL fallback
    }

    if (canShareMediaFiles()) {
      const shared = await shareBlobViaSystemSheet(typedBlob, safeName);
      if (shared === 'shared') return true;
    }
  }

  const blobUrl = URL.createObjectURL(typedBlob);
  triggerAnchorDownload(blobUrl, safeName);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
  return true;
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
