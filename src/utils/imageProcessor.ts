/**
 * Ultra-lightweight, bulletproof client image processor:
 * 1. Primary path: Native C++ `createImageBitmap` DCT decode/downscale.
 * 2. Secondary path: `URL.createObjectURL` + `<img>` with 8s decode timeout.
 * 3. Tertiary path (Android WebView fallback): `FileReader.readAsDataURL` + `<img>`.
 * Always validates the output data URL and paints white behind transparent pixels for JPEG.
 */

export interface CompressImageOptions {
  maxDimension?: number;
  quality?: number;
  maxBytes?: number;
}

function releaseCanvas(canvas: HTMLCanvasElement): void {
  try {
    canvas.width = 0;
    canvas.height = 0;
  } catch {
    // ignore
  }
}

function isValidImageDataUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.startsWith('data:image/') &&
    value.length > 64 &&
    value !== 'data:,'
  );
}

function computeTargetDimensions(
  srcWidth: number,
  srcHeight: number,
  maxDimension: number
): { width: number; height: number } {
  let width = Math.max(1, Math.round(srcWidth || maxDimension));
  let height = Math.max(1, Math.round(srcHeight || maxDimension));

  if (width > height) {
    if (width > maxDimension) {
      height = Math.max(1, Math.round((height * maxDimension) / width));
      width = maxDimension;
    }
  } else if (height > maxDimension) {
    width = Math.max(1, Math.round((width * maxDimension) / height));
    height = maxDimension;
  }
  return { width, height };
}

function exportCanvasWithBudget(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  maxDimension: number,
  initialQuality: number,
  maxBytes: number
): string {
  const { width, height } = computeTargetDimensions(srcWidth, srcHeight, maxDimension);
  const canvas = document.createElement('canvas');
  try {
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d');
    if (!ctx) return '';

    // Prevent transparent PNGs from turning solid black in JPEG output
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(source, 0, 0, width, height);

    let result = canvas.toDataURL('image/jpeg', initialQuality);
    if (!isValidImageDataUrl(result)) {
      result = canvas.toDataURL('image/png');
    }
    if (!isValidImageDataUrl(result)) return '';

    if (result.length > maxBytes) {
      const q2 = Math.max(0.36, initialQuality - 0.18);
      const smaller = canvas.toDataURL('image/jpeg', q2);
      if (isValidImageDataUrl(smaller)) {
        result = smaller;
      }
    }

    if (result.length > maxBytes) {
      const shrinkFactor = Math.min(0.72, Math.sqrt(maxBytes / result.length) * 0.92);
      const smallCanvas = document.createElement('canvas');
      try {
        smallCanvas.width = Math.max(1, Math.round(width * shrinkFactor));
        smallCanvas.height = Math.max(1, Math.round(height * shrinkFactor));
        const smallCtx =
          smallCanvas.getContext('2d', { alpha: false }) ||
          smallCanvas.getContext('2d');
        if (smallCtx) {
          smallCtx.fillStyle = '#ffffff';
          smallCtx.fillRect(0, 0, smallCanvas.width, smallCanvas.height);
          smallCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
          const shrunk = smallCanvas.toDataURL('image/jpeg', 0.52);
          if (isValidImageDataUrl(shrunk)) {
            result = shrunk;
          }
        }
      } finally {
        releaseCanvas(smallCanvas);
      }
    }

    return isValidImageDataUrl(result) ? result : '';
  } catch {
    return '';
  } finally {
    releaseCanvas(canvas);
  }
}

async function decodeDownscaledBitmap(
  blob: Blob,
  targetWidth: number
): Promise<ImageBitmap | null> {
  if (typeof createImageBitmap !== 'function') return null;

  // Only pass resizeWidth for large files so small/odd aspect images aren't distorted or rejected
  if (blob.size > 350_000) {
    try {
      const bm = await createImageBitmap(blob, {
        resizeWidth: targetWidth,
        resizeQuality: 'medium',
      } as ImageBitmapOptions);
      if (bm && bm.width > 0 && bm.height > 0) {
        return bm;
      }
      bm?.close?.();
    } catch {
      // Fall through to plain createImageBitmap
    }
  }

  try {
    const bm = await createImageBitmap(blob);
    if (bm && bm.width > 0 && bm.height > 0) {
      return bm;
    }
    bm?.close?.();
  } catch {
    // Fall through to Image element paths
  }
  return null;
}

function loadAndCompressViaImageSrc(
  src: string,
  maxDimension: number,
  initialQuality: number,
  maxBytes: number,
  timeoutMs = 8000
): Promise<string> {
  return new Promise((resolve) => {
    let settled = false;
    const img = new Image();
    const finish = (val: string) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(val);
    };

    const timer = window.setTimeout(() => finish(''), timeoutMs);

    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h) {
        finish('');
        return;
      }
      const out = exportCanvasWithBudget(
        img,
        w,
        h,
        maxDimension,
        initialQuality,
        maxBytes
      );
      finish(out);
    };
    img.onerror = () => finish('');
    img.src = src;
  });
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    try {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => resolve('');
      reader.readAsDataURL(blob);
    } catch {
      resolve('');
    }
  });
}

export async function compressImageFileLightweight(
  file: Blob,
  options: CompressImageOptions = {}
): Promise<string> {
  const maxDimension = options.maxDimension ?? 420;
  const initialQuality = options.quality ?? 0.65;
  const maxBytes = options.maxBytes ?? 220_000;

  if (typeof window === 'undefined' || !file || file.size === 0) return '';

  // 1. Native C++ createImageBitmap path
  const bitmap = await decodeDownscaledBitmap(
    file,
    Math.min(maxDimension * 2, 1600)
  );
  if (bitmap) {
    try {
      const out = exportCanvasWithBudget(
        bitmap,
        bitmap.width,
        bitmap.height,
        maxDimension,
        initialQuality,
        maxBytes
      );
      if (isValidImageDataUrl(out)) {
        return out;
      }
    } finally {
      try {
        bitmap.close();
      } catch {
        // ignore
      }
    }
  }

  // 2. ObjectURL + <img> decode fallback
  let objectUrl = '';
  try {
    objectUrl = URL.createObjectURL(file);
    const out = await loadAndCompressViaImageSrc(
      objectUrl,
      maxDimension,
      initialQuality,
      maxBytes
    );
    if (isValidImageDataUrl(out)) {
      return out;
    }
  } catch {
    // continue to FileReader fallback
  } finally {
    if (objectUrl) {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // ignore
      }
    }
  }

  // 3. FileReader DataURL + <img> fallback (helps WebViews where blob: image decode is restricted)
  if (file.size <= 14 * 1024 * 1024) {
    const rawDataUrl = await readBlobAsDataUrl(file);
    if (rawDataUrl) {
      if (rawDataUrl.startsWith('data:image/')) {
        const out = await loadAndCompressViaImageSrc(
          rawDataUrl,
          maxDimension,
          initialQuality,
          maxBytes
        );
        if (isValidImageDataUrl(out)) {
          return out;
        }
        // Small standard image or SVG already within byte budget
        if (
          rawDataUrl.length <= maxBytes &&
          /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i.test(rawDataUrl)
        ) {
          return rawDataUrl;
        }
      }
    }
  }

  return '';
}
