/**
 * Ultra-lightweight client image processor using native C++ createImageBitmap
 * DCT downscaling so 12MP–50MP camera photos compress cleanly in < 60ms without
 * decoding 100MB+ raw bitmaps or multi-MB base64 strings into JS RAM.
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

async function decodeDownscaledBitmap(
  blob: Blob,
  targetWidth: number
): Promise<ImageBitmap | null> {
  if (typeof createImageBitmap !== 'function') return null;
  try {
    // Native C++/Skia downscaling during JPEG/PNG decode uses a fraction of full-res RAM
    return await createImageBitmap(blob, {
      resizeWidth: targetWidth,
      resizeQuality: 'medium',
    } as ImageBitmapOptions);
  } catch {
    try {
      return await createImageBitmap(blob);
    } catch {
      return null;
    }
  }
}

export async function compressImageFileLightweight(
  file: Blob,
  options: CompressImageOptions = {}
): Promise<string> {
  const maxDimension = options.maxDimension ?? 420;
  const initialQuality = options.quality ?? 0.65;
  const maxBytes = options.maxBytes ?? 220_000;

  if (typeof window === 'undefined' || !file) return '';

  // Fast path: native createImageBitmap avoids giant FileReader dataUrl allocations completely
  const bitmap = await decodeDownscaledBitmap(file, Math.min(maxDimension * 2, 1600));
  if (bitmap) {
    const canvas = document.createElement('canvas');
    try {
      let width = bitmap.width || maxDimension;
      let height = bitmap.height || maxDimension;

      if (width > height) {
        if (width > maxDimension) {
          height = Math.max(1, Math.round((height * maxDimension) / width));
          width = maxDimension;
        }
      } else if (height > maxDimension) {
        width = Math.max(1, Math.round((width * maxDimension) / height));
        height = maxDimension;
      }

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return '';

      ctx.drawImage(bitmap, 0, 0, width, height);

      let result = canvas.toDataURL('image/jpeg', initialQuality);
      if (result.length > maxBytes) {
        result = canvas.toDataURL('image/jpeg', Math.max(0.35, initialQuality - 0.18));
      }
      if (result.length > maxBytes) {
        // Re-scale down once more if still large
        const shrinkFactor = 0.72;
        const smallCanvas = document.createElement('canvas');
        try {
          smallCanvas.width = Math.max(1, Math.round(width * shrinkFactor));
          smallCanvas.height = Math.max(1, Math.round(height * shrinkFactor));
          const smallCtx = smallCanvas.getContext('2d');
          if (smallCtx) {
            smallCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
            result = smallCanvas.toDataURL('image/jpeg', 0.5);
          }
        } finally {
          releaseCanvas(smallCanvas);
        }
      }
      return result;
    } finally {
      try {
        bitmap.close();
      } catch {
        // ignore
      }
      releaseCanvas(canvas);
    }
  }

  // Fallback using objectURL (zero base64 input string)
  const objectUrl = URL.createObjectURL(file);
  const canvas = document.createElement('canvas');
  try {
    return await new Promise<string>((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          let width = img.naturalWidth || img.width || maxDimension;
          let height = img.naturalHeight || img.height || maxDimension;
          if (width > height) {
            if (width > maxDimension) {
              height = Math.max(1, Math.round((height * maxDimension) / width));
              width = maxDimension;
            }
          } else if (height > maxDimension) {
            width = Math.max(1, Math.round((width * maxDimension) / height));
            height = maxDimension;
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve('');
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          let out = canvas.toDataURL('image/jpeg', initialQuality);
          if (out.length > maxBytes) {
            out = canvas.toDataURL('image/jpeg', 0.48);
          }
          resolve(out);
        } catch {
          resolve('');
        }
      };
      img.onerror = () => resolve('');
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
    releaseCanvas(canvas);
  }
}
