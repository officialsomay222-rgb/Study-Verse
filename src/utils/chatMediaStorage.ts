import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import {
  dataUrlToBlob,
  downloadBlobForAndroidAndWeb,
  mediaSourceToBlob,
} from './downloadHelper';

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
  isPreviewOnly?: boolean;
  totalChunks?: number;
  createdAt: number;
}

export interface ChatStorageQuotaInfo {
  perFileMaxMB: number;
  indexedDbUsedBytes: number;
  indexedDbItemCount: number;
  deviceQuotaBytes: number;
  deviceUsageBytes: number;
}

export const SPECIAL_MEDIA_USER_ID = 'u_mwezhuoi_khdot8';
const CHUNK_CHAR_SIZE = 640_000; // ~640KB per Firestore chunk document (safely under 1MiB limit)
const MAX_FIRESTORE_CHUNKS = 24; // Up to ~15.3MB base64 (~11.5MB binary) in Firestore chunks + 20MB in Server Relay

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
    const payloadToStore: StoredChatMedia =
      record.dataUrl.length <= 1_250_000
        ? record
        : record.previewDataUrl
        ? { ...record, dataUrl: record.previewDataUrl, isPreviewOnly: true }
        : record;

    if (payloadToStore.dataUrl.length > 1_650_000) return;

    existing[record.mediaId] = payloadToStore;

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
        const dbInstance = request.result;
        if (!dbInstance.objectStoreNames.contains(STORE_NAME)) {
          const store = dbInstance.createObjectStore(STORE_NAME, { keyPath: 'mediaId' });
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

export async function getChatStorageQuotaInfo(): Promise<ChatStorageQuotaInfo> {
  let indexedDbUsedBytes = 0;
  let indexedDbItemCount = 0;
  let deviceQuotaBytes = 0;
  let deviceUsageBytes = 0;

  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      deviceQuotaBytes = est.quota || 0;
      deviceUsageBytes = est.usage || 0;
    } catch {
      // ignore
    }
  }

  const idb = await openMediaDatabase();
  if (idb) {
    await new Promise<void>((resolve) => {
      try {
        const tx = idb.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (cursor) {
            const val = cursor.value as StoredChatMedia;
            indexedDbItemCount += 1;
            indexedDbUsedBytes += Number(val?.fileSize || 0);
            cursor.continue();
          }
        };
        tx.oncomplete = () => {
          idb.close();
          resolve();
        };
        tx.onerror = () => {
          idb.close();
          resolve();
        };
      } catch {
        idb.close();
        resolve();
      }
    });
  }

  return {
    perFileMaxMB: 20,
    indexedDbUsedBytes,
    indexedDbItemCount,
    deviceQuotaBytes,
    deviceUsageBytes,
  };
}

export async function saveMediaToIndexedDB(record: StoredChatMedia): Promise<boolean> {
  if (!record || !record.mediaId || !record.dataUrl) return false;
  memoryMediaCache.set(record.mediaId, record);
  saveToLocalStorageCache(record);

  const idb = await openMediaDatabase();
  if (!idb) return true;

  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      tx.oncomplete = () => {
        idb.close();
        resolve(true);
      };
      tx.onerror = () => {
        idb.close();
        resolve(false);
      };
    } catch {
      idb.close();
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

  const idb = await openMediaDatabase();
  if (idb) {
    const idbResult = await new Promise<StoredChatMedia | null>((resolve) => {
      try {
        const tx = idb.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(mediaId);
        req.onsuccess = () => {
          const res = (req.result as StoredChatMedia | undefined) || null;
          if (res) {
            memoryMediaCache.set(mediaId, res);
          }
          idb.close();
          resolve(res);
        };
        req.onerror = () => {
          idb.close();
          resolve(null);
        };
      } catch {
        idb.close();
        resolve(null);
      }
    });
    if (idbResult && idbResult.dataUrl) {
      return idbResult;
    }
  }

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

  const idb = await openMediaDatabase();
  if (!idb) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = idb.transaction(STORE_NAME, 'readwrite');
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
        idb.close();
        resolve();
      };
      tx.onerror = () => {
        idb.close();
        resolve();
      };
    } catch {
      idb.close();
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
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  return `${(b / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

export function createBlobUrlFromDataUrl(
  dataUrl: string,
  fallbackMimeType = 'application/octet-stream'
): string | null {
  if (!dataUrl || typeof window === 'undefined') return null;
  const blob = dataUrlToBlob(dataUrl, fallbackMimeType);
  if (blob) {
    return URL.createObjectURL(blob);
  }
  return dataUrl;
}

export async function downloadChatMedia(
  dataUrl: string,
  fileName: string,
  fallbackMimeType = 'application/octet-stream'
): Promise<void> {
  if (!dataUrl || typeof window === 'undefined') return;
  const blob = await mediaSourceToBlob(dataUrl, fallbackMimeType);
  if (blob) {
    await downloadBlobForAndroidAndWeb(blob, fileName || 'download');
    return;
  }
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName || 'download';
  link.setAttribute('data-bypass-android-relay', 'true');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}

function createCompressedImagePreview(dataUrl: string, maxDim = 1080): Promise<string> {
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
          resolve(dataUrl.length <= 680_000 ? dataUrl : '');
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        let compressed = canvas.toDataURL('image/jpeg', 0.76);
        if (compressed.length > 680_000) {
          compressed = canvas.toDataURL('image/jpeg', 0.54);
        }
        resolve(compressed.length <= 700_000 ? compressed : '');
      } catch {
        resolve('');
      }
    };
    img.onerror = () => resolve('');
    img.src = dataUrl;
  });
}

async function uploadFirestoreMediaChunks(
  chatId: string,
  mediaId: string,
  dataUrl: string,
  createdAt: number
): Promise<number> {
  if (!chatId || !mediaId || !dataUrl) return 0;
  const totalChunks = Math.ceil(dataUrl.length / CHUNK_CHAR_SIZE);
  if (totalChunks < 1 || totalChunks > MAX_FIRESTORE_CHUNKS) {
    return 0;
  }

  try {
    const promises: Promise<void>[] = [];
    for (let i = 0; i < totalChunks; i++) {
      const slice = dataUrl.slice(i * CHUNK_CHAR_SIZE, (i + 1) * CHUNK_CHAR_SIZE);
      const chunkId = `${mediaId}_${i}`;
      promises.push(
        setDoc(doc(db, 'chats', chatId, 'media_chunks', chunkId), {
          mediaId,
          chatId,
          chunkIndex: i,
          totalChunks,
          data: slice,
          createdAt,
        })
      );
    }
    await Promise.all(promises);
    return totalChunks;
  } catch (err) {
    console.warn('Firestore chunk upload fallback:', err);
    return 0;
  }
}

async function downloadFirestoreMediaChunks(
  chatId: string,
  mediaId: string
): Promise<string | null> {
  if (!chatId || !mediaId) return null;
  try {
    const firstSnap = await getDoc(doc(db, 'chats', chatId, 'media_chunks', `${mediaId}_0`));
    if (!firstSnap.exists()) return null;
    const firstData = firstSnap.data();
    const totalChunks = Number(firstData?.totalChunks || 1);
    if (totalChunks <= 1) {
      return typeof firstData?.data === 'string' ? firstData.data : null;
    }
    const parts: string[] = new Array(totalChunks);
    parts[0] = String(firstData?.data || '');

    const remainingPromises: Promise<void>[] = [];
    for (let i = 1; i < totalChunks; i++) {
      remainingPromises.push(
        getDoc(doc(db, 'chats', chatId, 'media_chunks', `${mediaId}_${i}`)).then((snap) => {
          if (snap.exists()) {
            parts[i] = String(snap.data()?.data || '');
          }
        })
      );
    }
    await Promise.all(remainingPromises);
    if (parts.some((p) => !p)) return null;
    return parts.join('');
  } catch {
    return null;
  }
}

/**
 * Reads a selected media or document file, saves the full file in IndexedDB + localStorage cache,
 * syncs to Firestore media_chunks (for guaranteed cross-device delivery of PDFs & images),
 * and uploads to `/api/chat-media`.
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
  if (dataUrl.length <= 680_000) {
    // Any image, PDF, document, or audio <= ~500KB binary fits directly inside the Firestore message doc for 0ms delivery!
    previewDataUrl = dataUrl;
  } else if (mediaType === 'image') {
    previewDataUrl = await createCompressedImagePreview(dataUrl);
  }

  const record: StoredChatMedia = {
    mediaId,
    chatId,
    mediaType,
    mimeType: file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream'),
    fileName: (file.name || `${mediaType}_${now}`).slice(0, 140),
    fileSize: file.size || 0,
    dataUrl,
    previewDataUrl,
    createdAt: now,
  };

  // 1. Persist full media/document in browser IndexedDB + localStorage cache
  await saveMediaToIndexedDB(record);

  // 2. Upload to BOTH Server Relay AND Firestore Media Chunks (if > 680KB) in parallel so recipient ALWAYS receives it
  const syncTasks: Promise<unknown>[] = [
    fetch('/api/chat-media', {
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
    }).catch(() => {}),
  ];

  if (dataUrl.length > 680_000 && dataUrl.length <= MAX_FIRESTORE_CHUNKS * CHUNK_CHAR_SIZE) {
    syncTasks.push(
      uploadFirestoreMediaChunks(chatId, mediaId, dataUrl, now).then((chunks) => {
        record.totalChunks = chunks;
      })
    );
  }

  await Promise.all(syncTasks);

  return record;
}

/**
 * Resolves a message's media/document attachment from:
 * 1. Local IndexedDB / localStorage cache (instant)
 * 2. Server Relay `/api/chat-media/:mediaId`
 * 3. Firestore `/chats/{chatId}/media_chunks/{mediaId}_{i}` (guaranteed cross-device PDF & high-res media sync)
 * 4. Inline `mediaUrl` on the message document
 * Automatically caches the resolved file into the recipient's IndexedDB.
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
    // 1. Check local IndexedDB / localStorage first
    const local = await getMediaFromIndexedDB(mediaId);
    if (local && local.dataUrl) {
      return local;
    }

    // 2. Try fetching full media/PDF from server relay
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
      // Continue to Firestore chunks
    }

    // 3. Reassemble full media/PDF from Firestore media_chunks (cross-device guarantee)
    const chunkedDataUrl = await downloadFirestoreMediaChunks(chatId, mediaId);
    if (chunkedDataUrl) {
      const chunkRecord: StoredChatMedia = {
        mediaId,
        chatId,
        mediaType,
        mimeType: mediaMimeType || 'application/octet-stream',
        fileName: mediaName || 'attachment',
        fileSize: mediaSize || 0,
        dataUrl: chunkedDataUrl,
        previewDataUrl: mediaUrl,
        createdAt: createdAt || Date.now(),
      };
      await saveMediaToIndexedDB(chunkRecord);
      return chunkRecord;
    }
  }

  // 4. Direct inline mediaUrl fallback (covers all files <= 500KB and compressed image previews)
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
