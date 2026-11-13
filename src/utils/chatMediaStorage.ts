export type ChatMediaType = 'image' | 'video' | 'audio' | 'file';

export interface StoredChatMedia {
  mediaId: string;
  chatId: string;
  mediaType: ChatMediaType;
  mimeType: string;
  fileName: string;
  fileSize: number;
  dataUrl: string;
  previewDataUrl?: string;
  createdAt: number;
}

export const SPECIAL_MEDIA_USER_ID = 'u_mwezhuoi_khdot8';

export function isMediaEnabledForUser(params: {
  myUserId?: string | null;
  activeChatId?: string | null;
}): boolean {
  const myClean = (params.myUserId || '').trim().toLowerCase();
  const chatClean = (params.activeChatId || '').trim().toLowerCase();
  if (myClean === SPECIAL_MEDIA_USER_ID || chatClean === SPECIAL_MEDIA_USER_ID) {
    return true;
  }
  return Boolean(myClean || chatClean);
}

const DB_NAME = 'studyverse_chat_media_db';
const DB_VERSION = 1;
const STORE_NAME = 'chat_media';
const LOCAL_STORAGE_MEDIA_KEY = 'studyverse_chat_media_ls_v1';

// Fast in-memory cache backed by IndexedDB + localStorage
const memoryMediaCache = new Map<string, StoredChatMedia>();

function readLocalStorageMediaMap(): Record<string, StoredChatMedia> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_MEDIA_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, StoredChatMedia>;
    }
  } catch {
    // ignore corrupt localStorage entry
  }
  return {};
}

function saveToLocalStorageCache(record: StoredChatMedia): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  if (!record || !record.mediaId || !record.dataUrl) return;
  try {
    const existing = readLocalStorageMediaMap();
    // Store full dataUrl in localStorage if <= 1.2MB, or previewDataUrl if available
    const payloadToStore: StoredChatMedia =
      record.dataUrl.length <= 1_250_000
        ? record
        : record.previewDataUrl
        ? { ...record, dataUrl: record.previewDataUrl }
        : record;

    // Only attempt localStorage write if payload is <= 1.6MB
    if (payloadToStore.dataUrl.length > 1_650_000) return;

    existing[record.mediaId] = payloadToStore;

    // Keep most recent 12 items sorted by createdAt
    const entries = Object.values(existing).sort(
      (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
    );

    let maxItems = Math.min(entries.length, 12);
    while (maxItems > 0) {
      const subset: Record<string, StoredChatMedia> = {};
      for (let i = 0; i < maxItems; i++) {
        subset[entries[i].mediaId] = entries[i];
      }
      try {
        window.localStorage.setItem(LOCAL_STORAGE_MEDIA_KEY, JSON.stringify(subset));
        break;
      } catch {
        maxItems -= 1;
      }
    }
  } catch {
    // Quota exceeded or disabled — IndexedDB handles larger payloads
  }
}

function removeChatFromLocalStorageCache(chatId: string): void {
  if (typeof window === 'undefined' || !window.localStorage || !chatId) return;
  try {
    const existing = readLocalStorageMediaMap();
    let changed = false;
    for (const key of Object.keys(existing)) {
      if (existing[key]?.chatId === chatId) {
        delete existing[key];
        changed = true;
      }
    }
    if (changed) {
      window.localStorage.setItem(LOCAL_STORAGE_MEDIA_KEY, JSON.stringify(existing));
    }
  } catch {
    // ignore
  }
}

function openMediaDatabase(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'mediaId' });
          store.createIndex('by_chatId', 'chatId', { unique: false });
          store.createIndex('by_createdAt', 'createdAt', { unique: false });
        }
      };

      request.onsuccess = () => {
        resolve(request.result);
      };

      request.onerror = () => {
        console.warn('IndexedDB open error:', request.error);
        resolve(null);
      };
    } catch (err) {
      console.warn('IndexedDB unavailable:', err);
      resolve(null);
    }
  });
}

export async function saveMediaToIndexedDB(record: StoredChatMedia): Promise<boolean> {
  if (!record || !record.mediaId || !record.dataUrl) return false;
  memoryMediaCache.set(record.mediaId, record);
  saveToLocalStorageCache(record);

  const db = await openMediaDatabase();
  if (!db) return true;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export function getCachedMediaSync(mediaId?: string): StoredChatMedia | null {
  if (!mediaId) return null;
  const mem = memoryMediaCache.get(mediaId);
  if (mem) return mem;

  const lsMap = readLocalStorageMediaMap();
  const lsItem = lsMap[mediaId];
  if (lsItem && lsItem.dataUrl) {
    memoryMediaCache.set(mediaId, lsItem);
    return lsItem;
  }
  return null;
}

export async function getMediaFromIndexedDB(
  mediaId: string
): Promise<StoredChatMedia | null> {
  if (!mediaId) return null;
  const cached = memoryMediaCache.get(mediaId);
  if (cached) return cached;

  const db = await openMediaDatabase();
  if (db) {
    const idbResult = await new Promise<StoredChatMedia | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(mediaId);
        req.onsuccess = () => {
          const res = (req.result as StoredChatMedia | undefined) || null;
          if (res) {
            memoryMediaCache.set(mediaId, res);
          }
          db.close();
          resolve(res);
        };
        req.onerror = () => {
          db.close();
          resolve(null);
        };
      } catch {
        db.close();
        resolve(null);
      }
    });
    if (idbResult && idbResult.dataUrl) {
      return idbResult;
    }
  }

  // Fallback to localStorage cache
  const lsMap = readLocalStorageMediaMap();
  const lsItem = lsMap[mediaId] || null;
  if (lsItem) {
    memoryMediaCache.set(mediaId, lsItem);
  }
  return lsItem;
}

export async function deleteChatMediaFromIndexedDB(chatId: string): Promise<void> {
  if (!chatId) return;
  for (const [k, v] of memoryMediaCache.entries()) {
    if (v.chatId === chatId) {
      memoryMediaCache.delete(k);
    }
  }
  removeChatFromLocalStorageCache(chatId);

  const db = await openMediaDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const index = store.index('by_chatId');
      const req = index.openCursor(IDBKeyRange.only(chatId));
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        }
      };
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export function detectChatMediaType(mimeType: string, fileName: string): ChatMediaType {
  const mime = (mimeType || '').toLowerCase();
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  const ext = (fileName.split('.').pop() || '').toLowerCase();
  if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'avif', 'heic'].includes(ext)) {
    return 'image';
  }
  if (['mp4', 'webm', 'mov', 'mkv', 'm4v'].includes(ext)) {
    return 'video';
  }
  if (['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac'].includes(ext)) {
    return 'audio';
  }
  return 'file';
}

export function getFileExtensionBadge(fileName?: string, mimeType?: string): string {
  const ext = ((fileName || '').split('.').pop() || '').trim().toUpperCase();
  if (ext && ext.length >= 2 && ext.length <= 6 && /^[A-Z0-9]+$/.test(ext)) {
    return ext;
  }
  const mime = (mimeType || '').toLowerCase();
  if (mime.includes('pdf')) return 'PDF';
  if (mime.includes('word') || mime.includes('doc')) return 'DOC';
  if (mime.includes('sheet') || mime.includes('excel') || mime.includes('csv')) return 'XLS';
  if (mime.includes('presentation') || mime.includes('powerpoint')) return 'PPT';
  if (mime.includes('zip') || mime.includes('compressed')) return 'ZIP';
  if (mime.includes('text/plain')) return 'TXT';
  if (mime.startsWith('image/')) return 'IMG';
  if (mime.startsWith('video/')) return 'VID';
  if (mime.startsWith('audio/')) return 'AUD';
  return 'DOC';
}

export function formatFileSize(bytes?: number): string {
  const b = Math.max(0, Number(bytes || 0));
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

export function downloadChatMedia(
  dataUrl: string,
  fileName: string,
  fallbackMimeType = 'application/octet-stream'
): void {
  if (!dataUrl || typeof window === 'undefined') return;
  try {
    if (dataUrl.startsWith('data:')) {
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx !== -1) {
        const header = dataUrl.slice(0, commaIdx);
        const base64 = dataUrl.slice(commaIdx + 1);
        const mimeMatch = header.match(/data:([^;]+)/i);
        const mime = mimeMatch ? mimeMatch[1] : fallbackMimeType;
        const binary = window.atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: mime });
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        link.download = fileName || 'download';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.setTimeout(() => URL.revokeObjectURL(blobUrl), 15_000);
        return;
      }
    }
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = fileName || 'download';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch {
    // Fallback direct anchor
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = fileName || 'download';
    link.click();
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}

function createCompressedImagePreview(dataUrl: string, maxDim = 960): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        let width = img.width || 600;
        let height = img.height || 600;
        if (width > height) {
          if (width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          }
        } else if (height > maxDim) {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl.length <= 340_000 ? dataUrl : '');
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        let compressed = canvas.toDataURL('image/jpeg', 0.68);
        if (compressed.length > 340_000) {
          compressed = canvas.toDataURL('image/jpeg', 0.48);
        }
        resolve(compressed.length <= 360_000 ? compressed : '');
      } catch {
        resolve('');
      }
    };
    img.onerror = () => resolve('');
    img.src = dataUrl;
  });
}

/**
 * Reads a selected media or document file, saves the full file in IndexedDB + localStorage cache,
 * and uploads a backup copy to `/api/chat-media` so both sender & receiver can load + cache it locally.
 */
export async function prepareAndStoreChatMedia(
  file: File,
  chatId: string
): Promise<StoredChatMedia> {
  const dataUrl = await readFileAsDataUrl(file);
  const mediaType = detectChatMediaType(file.type, file.name);
  const now = Date.now();
  const mediaId = `med_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

  let previewDataUrl: string | undefined;
  if (mediaType === 'image') {
    previewDataUrl = await createCompressedImagePreview(dataUrl);
  } else if (dataUrl.length <= 350_000) {
    // Small documents, PDFs, TXT, audio, or clips <= ~260KB binary also inline into Firestore mediaUrl for instant zero-latency sync
    previewDataUrl = dataUrl;
  }

  const record: StoredChatMedia = {
    mediaId,
    chatId,
    mediaType,
    mimeType: file.type || 'application/octet-stream',
    fileName: (file.name || `${mediaType}_${now}`).slice(0, 140),
    fileSize: file.size || 0,
    dataUrl,
    previewDataUrl,
    createdAt: now,
  };

  // 1. Persist full media/document in browser IndexedDB + localStorage cache
  await saveMediaToIndexedDB(record);

  // 2. Also upload to server media relay so the other chat participant caches it into their IndexedDB + localStorage
  try {
    await fetch('/api/chat-media', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mediaId: record.mediaId,
        chatId: record.chatId,
        mediaType: record.mediaType,
        mimeType: record.mimeType,
        fileName: record.fileName,
        fileSize: record.fileSize,
        dataUrl: record.dataUrl,
        createdAt: record.createdAt,
      }),
    });
  } catch {
    // Offline or local-only fallback still works via IndexedDB + localStorage + previewDataUrl
  }

  return record;
}

/**
 * Resolves a message's media/document attachment from IndexedDB / localStorage first;
 * if not yet cached locally, fetches from `/api/chat-media/:mediaId` or inline `mediaUrl`
 * and saves it into IndexedDB + localStorage.
 */
export async function resolveMediaFromIndexedDB(params: {
  mediaId?: string;
  chatId: string;
  mediaType?: ChatMediaType;
  mediaName?: string;
  mediaMimeType?: string;
  mediaSize?: number;
  mediaUrl?: string;
  createdAt?: number;
}): Promise<StoredChatMedia | null> {
  const {
    mediaId,
    chatId,
    mediaType = 'image',
    mediaName,
    mediaMimeType,
    mediaSize,
    mediaUrl,
    createdAt,
  } = params;
  if (!mediaId && !mediaUrl) return null;

  if (mediaId) {
    const local = await getMediaFromIndexedDB(mediaId);
    if (local && local.dataUrl) {
      return local;
    }

    // Try fetching full media/document from server relay and caching into IndexedDB + localStorage
    try {
      const res = await fetch(`/api/chat-media/${encodeURIComponent(mediaId)}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.media && typeof data.media.dataUrl === 'string') {
          const fetchedRecord: StoredChatMedia = {
            mediaId,
            chatId: data.media.chatId || chatId,
            mediaType: data.media.mediaType || mediaType,
            mimeType: data.media.mimeType || mediaMimeType || 'application/octet-stream',
            fileName: data.media.fileName || mediaName || 'attachment',
            fileSize: data.media.fileSize || mediaSize || 0,
            dataUrl: data.media.dataUrl,
            previewDataUrl: mediaUrl,
            createdAt: data.media.createdAt || createdAt || Date.now(),
          };
          await saveMediaToIndexedDB(fetchedRecord);
          return fetchedRecord;
        }
      }
    } catch {
      // Fall back to inline mediaUrl below
    }
  }

  if (mediaUrl) {
    const fallbackRecord: StoredChatMedia = {
      mediaId: mediaId || `inline_${createdAt || Date.now()}`,
      chatId,
      mediaType,
      mimeType: mediaMimeType || 'application/octet-stream',
      fileName: mediaName || 'attachment',
      fileSize: mediaSize || 0,
      dataUrl: mediaUrl,
      previewDataUrl: mediaUrl,
      createdAt: createdAt || Date.now(),
    };
    if (mediaId) {
      await saveMediaToIndexedDB(fallbackRecord);
    }
    return fallbackRecord;
  }

  return null;
}
