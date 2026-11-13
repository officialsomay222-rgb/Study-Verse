import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import {
  blobToDataUrl,
  dataUrlToBlob,
  downloadBlobForAndroidAndWeb,
  mediaSourceToBlob,
  triggerDirectServerDownload,
  isServerUrlReachable,
} from './downloadHelper';
import { compressImageFileLightweight } from './imageProcessor';

export type ChatMediaType = 'image' | 'video' | 'audio' | 'file';

export interface StoredChatMedia {
  mediaId: string;
  chatId: string;
  mediaType: ChatMediaType;
  mimeType: string;
  fileName: string;
  fileSize: number;
  blob?: Blob;
  dataUrl: string;
  previewDataUrl?: string;
  serverFileUrl?: string;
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
export const MAX_CHAT_MEDIA_BYTES = 25 * 1024 * 1024; // 25MB max per file
const SMALL_INLINE_BINARY_BYTES = 500_000; // <= ~500KB embeds cleanly inside Firestore msg doc (~680KB base64)
const FIRESTORE_CHUNK_MAX_BINARY_BYTES = 8 * 1024 * 1024; // <= 8MB also backs up to Firestore chunks sequentially
const CHUNK_CHAR_SIZE = 640_000; // ~640KB per Firestore chunk document (safely under 1MiB limit)
const MAX_FIRESTORE_CHUNKS = 18;
const MAX_IN_MEMORY_CACHE_BYTES = 1_200_000; // Never pin multi-MB files in JS RAM Map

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

export function getChatMediaServerFileUrl(
  mediaId: string,
  fileName?: string,
  asDownload = false
): string {
  const cleanId = (mediaId || '').trim();
  const cleanName = (fileName || 'attachment').trim() || 'attachment';
  if (!cleanId) return '';
  return `/api/chat-media/file/${encodeURIComponent(cleanId)}/${encodeURIComponent(cleanName)}${
    asDownload ? '?download=1' : ''
  }`;
}

const DB_NAME = 'studyverse_chat_media_db';
const DB_VERSION = 1;
const STORE_NAME = 'chat_media';
const LOCAL_STORAGE_MEDIA_KEY = 'studyverse_chat_media_ls_v1';

// Lightweight memory cache ONLY for small attachments / compressed previews (< 1.2MB)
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
  if (!record || !record.mediaId) return;
  const candidateDataUrl = record.dataUrl || record.previewDataUrl || '';
  if (!candidateDataUrl || candidateDataUrl.length > 1_250_000) return;

  try {
    const existing = readLocalStorageMediaMap();
    const { blob: _ignoredBlob, ...metaWithoutBlob } = record;
    const payloadToStore: StoredChatMedia =
      record.dataUrl && record.dataUrl.length <= 1_250_000
        ? metaWithoutBlob
        : {
            ...metaWithoutBlob,
            dataUrl: candidateDataUrl,
            isPreviewOnly: true,
          };

    if (payloadToStore.dataUrl.length > 1_450_000) return;

    existing[record.mediaId] = payloadToStore;

    const entries = Object.values(existing).sort(
      (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
    );

    let maxItems = Math.min(entries.length, 10);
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
            indexedDbUsedBytes += Number(val?.fileSize || val?.blob?.size || 0);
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
    perFileMaxMB: 25,
    indexedDbUsedBytes,
    indexedDbItemCount,
    deviceQuotaBytes,
    deviceUsageBytes,
  };
}

async function evictOldestMediaFromIndexedDB(count = 6): Promise<void> {
  const idb = await openMediaDatabase();
  if (!idb) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = idb.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const index = store.index('by_createdAt');
      let deleted = 0;
      const req = index.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor && deleted < count) {
          cursor.delete();
          deleted += 1;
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

async function putRecordToIdb(record: StoredChatMedia): Promise<boolean> {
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

export async function saveMediaToIndexedDB(record: StoredChatMedia): Promise<boolean> {
  if (!record || !record.mediaId || (!record.blob && !record.dataUrl)) return false;

  const estimatedSize =
    record.blob?.size || record.fileSize || record.dataUrl?.length || 0;
  if (estimatedSize <= MAX_IN_MEMORY_CACHE_BYTES) {
    memoryMediaCache.set(record.mediaId, record);
    saveToLocalStorageCache(record);
  } else if (record.previewDataUrl && record.previewDataUrl.length <= 450_000) {
    // Store only lightweight preview metadata in memory cache for instant scroll
    memoryMediaCache.set(record.mediaId, {
      ...record,
      blob: undefined,
      dataUrl: '',
      isPreviewOnly: true,
    });
  }

  const saved = await putRecordToIdb(record);
  if (saved) return true;

  // Auto-evict oldest items on quota pressure and retry once
  await evictOldestMediaFromIndexedDB(6);
  return putRecordToIdb(record);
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
  if (cached && !cached.isPreviewOnly && (cached.blob || cached.dataUrl)) {
    return cached;
  }

  const idb = await openMediaDatabase();
  if (idb) {
    const idbResult = await new Promise<StoredChatMedia | null>((resolve) => {
      try {
        const tx = idb.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(mediaId);
        req.onsuccess = () => {
          const res = (req.result as StoredChatMedia | undefined) || null;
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
    if (idbResult && (idbResult.blob || idbResult.dataUrl || idbResult.serverFileUrl)) {
      return idbResult;
    }
  }

  const lsMap = readLocalStorageMediaMap();
  const lsItem = lsMap[mediaId] || null;
  if (lsItem && lsItem.dataUrl) {
    memoryMediaCache.set(mediaId, lsItem);
  }
  return lsItem;
}

export async function getMediaBlobFromIndexedDB(
  mediaId?: string
): Promise<Blob | null> {
  if (!mediaId) return null;
  const rec = await getMediaFromIndexedDB(mediaId);
  if (!rec) return null;
  if (rec.blob instanceof Blob && rec.blob.size > 0) {
    return rec.blob;
  }
  if (rec.dataUrl) {
    return mediaSourceToBlob(rec.dataUrl, rec.mimeType);
  }
  return null;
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

export async function createObjectUrlForMediaRecord(
  record: StoredChatMedia | null,
  fallbackUrl?: string
): Promise<{ url: string; isObjectUrl: boolean } | null> {
  if (record?.blob instanceof Blob && record.blob.size > 0) {
    return { url: URL.createObjectURL(record.blob), isObjectUrl: true };
  }
  if (record?.serverFileUrl) {
    return { url: record.serverFileUrl, isObjectUrl: false };
  }
  const sourceUrl = record?.dataUrl || fallbackUrl || '';
  if (!sourceUrl) return null;
  if (sourceUrl.startsWith('data:') && sourceUrl.length > 500_000) {
    const decoded = await mediaSourceToBlob(sourceUrl, record?.mimeType);
    if (decoded) {
      return { url: URL.createObjectURL(decoded), isObjectUrl: true };
    }
  }
  return { url: sourceUrl, isObjectUrl: false };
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
  optionsOrSrc:
    | string
    | {
        mediaId?: string;
        chatId?: string;
        blob?: Blob;
        dataUrl?: string;
        fileName: string;
        mimeType?: string;
      },
  legacyFileName?: string,
  legacyMimeType = 'application/octet-stream'
): Promise<void> {
  if (typeof window === 'undefined') return;

  const opts =
    typeof optionsOrSrc === 'string'
      ? {
          dataUrl: optionsOrSrc,
          fileName: legacyFileName || 'download',
          mimeType: legacyMimeType,
        }
      : optionsOrSrc;

  const safeName = (opts.fileName || 'download').trim() || 'download';
  const safeMime = opts.mimeType || 'application/octet-stream';
  const directServerUrl = opts.mediaId
    ? getChatMediaServerFileUrl(opts.mediaId, safeName, true)
    : undefined;

  // 1. If the binary file is alive on the server, stream straight via browser/DownloadManager (0 JS RAM!)
  if (directServerUrl && navigator.onLine !== false) {
    const streamed = await triggerDirectServerDownload(directServerUrl, safeName);
    if (streamed) return;
  }

  // 2. Obtain native Blob directly without giant base64 strings
  let blob: Blob | null =
    opts.blob instanceof Blob && opts.blob.size > 0 ? opts.blob : null;

  if (!blob && opts.mediaId) {
    blob = await getMediaBlobFromIndexedDB(opts.mediaId);
  }

  if (!blob && opts.dataUrl) {
    blob = await mediaSourceToBlob(opts.dataUrl, safeMime);
  }

  if (!blob && opts.mediaId && opts.chatId) {
    // Last-resort cross-device chunk recovery
    const chunkDataUrl = await downloadFirestoreMediaChunks(opts.chatId, opts.mediaId);
    if (chunkDataUrl) {
      blob = await mediaSourceToBlob(chunkDataUrl, safeMime);
    }
  }

  if (blob) {
    await downloadBlobForAndroidAndWeb(blob, safeName, {
      directServerUrl,
    });
    return;
  }

  // Final fallback for direct URLs
  if (directServerUrl) {
    await triggerDirectServerDownload(directServerUrl, safeName);
  }
}

async function createCompressedImagePreviewFromFile(
  file: File,
  maxDim = 960
): Promise<string> {
  return compressImageFileLightweight(file, {
    maxDimension: maxDim,
    quality: 0.72,
    maxBytes: 420_000,
  });
}

// 480,000 is an exact multiple of 3 so base64 encoding emits zero `=` padding until the very last chunk
const RAW_SLICE_BYTES = 480_000;

function uint8ToBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const sub = bytes.subarray(i, i + CHUNK);
    binary += String.fromCharCode.apply(null, sub as unknown as number[]);
  }
  return window.btoa(binary);
}

async function uploadFirestoreMediaChunks(
  chatId: string,
  mediaId: string,
  file: Blob,
  mimeType: string,
  createdAt: number
): Promise<number> {
  if (!chatId || !mediaId || !file || file.size > FIRESTORE_CHUNK_MAX_BINARY_BYTES) {
    return 0;
  }

  const totalChunks = Math.ceil(file.size / RAW_SLICE_BYTES);
  if (totalChunks < 1 || totalChunks > MAX_FIRESTORE_CHUNKS) {
    return 0;
  }

  const safeMime = mimeType || 'application/octet-stream';

  try {
    // Read & encode strictly 480KB binary slices at a time so RAM stays under 1MB even for 8MB uploads
    for (let i = 0; i < totalChunks; i += 2) {
      const batch: Promise<void>[] = [];
      for (let j = i; j < Math.min(i + 2, totalChunks); j++) {
        const start = j * RAW_SLICE_BYTES;
        const end = Math.min(file.size, start + RAW_SLICE_BYTES);
        const ab = await file.slice(start, end).arrayBuffer();
        const b64 = uint8ToBase64(new Uint8Array(ab));
        const chunkPayload = j === 0 ? `data:${safeMime};base64,${b64}` : b64;
        const chunkId = `${mediaId}_${j}`;

        batch.push(
          setDoc(doc(db, 'chats', chatId, 'media_chunks', chunkId), {
            mediaId,
            chatId,
            chunkIndex: j,
            totalChunks,
            data: chunkPayload,
            createdAt,
          })
        );
      }
      await Promise.all(batch);
      await new Promise((r) => window.setTimeout(r, 0));
    }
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
    const firstSnap = await getDoc(
      doc(db, 'chats', chatId, 'media_chunks', `${mediaId}_0`)
    );
    if (!firstSnap.exists()) return null;
    const firstData = firstSnap.data();
    const totalChunks = Number(firstData?.totalChunks || 1);
    if (totalChunks <= 1) {
      return typeof firstData?.data === 'string' ? firstData.data : null;
    }
    const parts: string[] = new Array(totalChunks);
    parts[0] = String(firstData?.data || '');

    for (let i = 1; i < totalChunks; i += 4) {
      const batch: Promise<void>[] = [];
      for (let j = i; j < Math.min(i + 4, totalChunks); j++) {
        batch.push(
          getDoc(doc(db, 'chats', chatId, 'media_chunks', `${mediaId}_${j}`)).then(
            (snap) => {
              if (snap.exists()) {
                parts[j] = String(snap.data()?.data || '');
              }
            }
          )
        );
      }
      await Promise.all(batch);
    }
    if (parts.some((p) => !p)) return null;
    return parts.join('');
  } catch {
    return null;
  }
}

async function probeMimeFromMagicBytes(file: Blob): Promise<string> {
  if (!file || file.size < 4) return '';
  try {
    const headerBuf = await file.slice(0, 16).arrayBuffer();
    const b = new Uint8Array(headerBuf);
    // JPEG: FF D8 FF
    if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
      return 'image/jpeg';
    }
    // PNG: 89 50 4E 47
    if (b.length >= 4 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
      return 'image/png';
    }
    // GIF: 47 49 46 38
    if (b.length >= 4 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) {
      return 'image/gif';
    }
    // WEBP: RIFF....WEBP
    if (
      b.length >= 12 &&
      b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
      b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
    ) {
      return 'image/webp';
    }
    // BMP: 42 4D
    if (b.length >= 2 && b[0] === 0x42 && b[1] === 0x4d) {
      return 'image/bmp';
    }
    // PDF: %PDF-
    if (b.length >= 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) {
      return 'application/pdf';
    }
  } catch {
    // ignore header probe error
  }
  return '';
}

async function stabilizePickedBlob(file: Blob, mimeType: string): Promise<Blob> {
  if (!file) return file;
  // Copy <= 4MB files into an immutable RAM-backed Blob so Android content:// picker handles never go stale
  if (file.size > 0 && file.size <= 4 * 1024 * 1024) {
    try {
      const ab = await file.arrayBuffer();
      return new Blob([ab], { type: mimeType || file.type || 'application/octet-stream' });
    } catch {
      return file;
    }
  }
  return file;
}

const pendingBinaryUploads = new Map<string, Promise<boolean>>();

async function uploadBinaryToServer(
  record: StoredChatMedia,
  blob: Blob
): Promise<boolean> {
  // Prefer direct zero-copy octet-stream socket upload first (0 FormData cloning, 0 server Buffer RAM)
  try {
    const qs = new URLSearchParams({
      mediaId: record.mediaId,
      chatId: record.chatId,
      mediaType: record.mediaType,
      fileName: record.fileName,
      mimeType: record.mimeType,
      createdAt: String(record.createdAt),
    });
    const rawRes = await fetch(`/api/chat-media/binary?${qs.toString()}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: blob,
    });
    if (rawRes.ok) return true;
  } catch {
    // Fallback to FormData below
  }

  try {
    const formData = new FormData();
    formData.append('mediaId', record.mediaId);
    formData.append('chatId', record.chatId);
    formData.append('mediaType', record.mediaType);
    formData.append('fileName', record.fileName);
    formData.append('mimeType', record.mimeType);
    formData.append('createdAt', String(record.createdAt));
    formData.append('file', blob, record.fileName);

    const res = await fetch('/api/chat-media/binary', {
      method: 'POST',
      body: formData,
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Waits briefly before sending the Firestore message so the server binary stream
 * is already available to recipients immediately upon arrival (bounded by timeoutMs).
 */
export async function waitForMediaUploadReady(
  mediaId?: string,
  timeoutMs = 10_000
): Promise<boolean> {
  if (!mediaId) return true;
  const pending = pendingBinaryUploads.get(mediaId);
  if (!pending) return true;

  let timer: number | undefined;
  try {
    const ok = await Promise.race<boolean>([
      pending,
      new Promise<boolean>((resolve) => {
        timer = window.setTimeout(() => resolve(false), timeoutMs);
      }),
    ]);
    return ok;
  } finally {
    if (timer !== undefined) {
      window.clearTimeout(timer);
    }
  }
}

/**
 * Prepares a selected media or document file cleanly & fast (< 150ms for UI):
 * - Probes magic bytes for MIME-less Android gallery files.
 * - Generates a universal lightweight JPEG/PNG preview thumbnail for ALL images.
 * - Saves native `Blob` in IndexedDB without pinning 20MB strings in RAM.
 * - Starts server binary upload + optional Firestore `media_chunks` backup immediately
 *   in the background without stalling the chat composer spinner.
 */
export async function prepareAndStoreChatMedia(
  file: File,
  chatId: string,
  options?: { preferredMediaType?: ChatMediaType }
): Promise<StoredChatMedia> {
  if (!file || file.size <= 0) {
    throw new Error('Selected file is empty or unreadable.');
  }
  if (file.size > MAX_CHAT_MEDIA_BYTES) {
    throw new Error('File must be under 25MB.');
  }

  const probedMime = await probeMimeFromMagicBytes(file);
  const rawName = (file.name || '').trim();
  const cleanMime =
    probedMime ||
    (file.type && file.type !== 'application/octet-stream' ? file.type : '') ||
    (rawName.toLowerCase().endsWith('.pdf')
      ? 'application/pdf'
      : options?.preferredMediaType === 'image'
      ? 'image/jpeg'
      : 'application/octet-stream');

  let mediaType = detectChatMediaType(cleanMime, rawName);
  if (
    mediaType === 'file' &&
    options?.preferredMediaType &&
    options.preferredMediaType !== 'file' &&
    (!file.type || file.type === 'application/octet-stream')
  ) {
    mediaType = options.preferredMediaType;
  }

  const now = Date.now();
  const mediaId = `med_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const defaultExt =
    mediaType === 'image'
      ? '.jpg'
      : mediaType === 'video'
      ? '.mp4'
      : mediaType === 'audio'
      ? '.mp3'
      : cleanMime === 'application/pdf'
      ? '.pdf'
      : '';
  const cleanName = (rawName || `${mediaType}_${now}${defaultExt}`).slice(0, 140);

  const stableBlob = await stabilizePickedBlob(file, cleanMime);

  let smallDataUrl = '';
  let previewDataUrl: string | undefined;

  if (mediaType === 'image') {
    // Always produce a lightweight universal preview image first (fixes PNG/HEIC/large photo sizing)
    const compressedPreview = await createCompressedImagePreviewFromFile(
      stableBlob as File,
      960
    );
    if (compressedPreview && compressedPreview.length <= 680_000) {
      previewDataUrl = compressedPreview;
    }
    if (stableBlob.size <= SMALL_INLINE_BINARY_BYTES) {
      try {
        smallDataUrl = await blobToDataUrl(stableBlob);
      } catch {
        smallDataUrl = previewDataUrl || '';
      }
      if (!previewDataUrl && smallDataUrl && smallDataUrl.length <= 680_000) {
        previewDataUrl = smallDataUrl;
      }
    }
  } else if (stableBlob.size <= SMALL_INLINE_BINARY_BYTES) {
    try {
      smallDataUrl = await blobToDataUrl(stableBlob);
      if (smallDataUrl && smallDataUrl.length <= 680_000) {
        previewDataUrl = smallDataUrl;
      }
    } catch {
      smallDataUrl = '';
    }
  }

  const serverFileUrl = getChatMediaServerFileUrl(mediaId, cleanName, false);

  const record: StoredChatMedia = {
    mediaId,
    chatId,
    mediaType,
    mimeType: cleanMime,
    fileName: cleanName,
    fileSize: stableBlob.size || file.size || 0,
    blob: stableBlob,
    dataUrl: smallDataUrl,
    previewDataUrl,
    serverFileUrl,
    createdAt: now,
  };

  // 1. Persist locally in IndexedDB (fall back gracefully if IDB unavailable/virtual-FD)
  try {
    const saved = await saveMediaToIndexedDB(record);
    if (!saved && stableBlob === file && file.size <= 12 * 1024 * 1024) {
      const ab = await file.arrayBuffer().catch(() => null);
      if (ab) {
        record.blob = new Blob([ab], { type: cleanMime });
        await saveMediaToIndexedDB(record);
      }
    }
  } catch {
    // Keep staging alive via memoryMediaCache & server upload even if IndexedDB is blocked
    if (previewDataUrl) {
      memoryMediaCache.set(mediaId, {
        ...record,
        blob: stableBlob.size <= MAX_IN_MEMORY_CACHE_BYTES ? stableBlob : undefined,
        isPreviewOnly: stableBlob.size > MAX_IN_MEMORY_CACHE_BYTES,
      });
    }
  }

  // 2. Start binary server upload right away (awaited cleanly in handleSend, never blocks UI staging!)
  const binaryPromise = uploadBinaryToServer(record, record.blob || stableBlob)
    .catch(() => false)
    .finally(() => {
      window.setTimeout(() => {
        if (pendingBinaryUploads.get(mediaId) === binaryPromise) {
          pendingBinaryUploads.delete(mediaId);
        }
      }, 30_000);
    });
  pendingBinaryUploads.set(mediaId, binaryPromise);

  // 3. Fire-and-forget Firestore chunk backup (500KB–8MB) so slow/offline Firestore NEVER hangs staging
  if (
    stableBlob.size > SMALL_INLINE_BINARY_BYTES &&
    stableBlob.size <= FIRESTORE_CHUNK_MAX_BINARY_BYTES
  ) {
    void uploadFirestoreMediaChunks(
      chatId,
      mediaId,
      record.blob || stableBlob,
      cleanMime,
      now
    ).catch(() => 0);
  }

  return record;
}

/**
 * Resolves a message's media/document attachment using native Blobs / direct streaming URLs:
 * 1. Local IndexedDB (instant zero-copy Blob)
 * 2. Server binary stream `/api/chat-media/file/:mediaId/:fileName` (streams directly without base64 JSON)
 * 3. Legacy `/api/chat-media/:mediaId` & Firestore `media_chunks`
 * 4. Inline `mediaUrl` on the message document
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

  const fallbackName = mediaName || 'attachment';
  const fallbackMime = mediaMimeType || 'application/octet-stream';

  if (mediaId) {
    // 1. Check local IndexedDB first
    const local = await getMediaFromIndexedDB(mediaId);
    if (local && !local.isPreviewOnly && (local.blob || local.dataUrl)) {
      return {
        ...local,
        serverFileUrl:
          local.serverFileUrl ||
          getChatMediaServerFileUrl(mediaId, local.fileName || fallbackName, false),
      };
    }

    // 2. Check server binary endpoint via lightweight HEAD request
    const streamUrl = getChatMediaServerFileUrl(mediaId, fallbackName, false);
    if (navigator.onLine !== false) {
      const serverExists = await isServerUrlReachable(streamUrl);
      if (serverExists) {
        const expectedSize = Number(mediaSize || 0);
        // For large >8MB files or videos/audio/PDF docs on server: stream zero-copy directly by URL
        // without stuffing 20MB into JS heap up front! For images/moderate files <= 6MB, cache Blob in IDB.
        if (
          mediaType === 'video' ||
          mediaType === 'audio' ||
          (mediaType === 'file' && expectedSize > 4 * 1024 * 1024)
        ) {
          return {
            mediaId,
            chatId,
            mediaType,
            mimeType: fallbackMime,
            fileName: fallbackName,
            fileSize: expectedSize,
            dataUrl: mediaUrl || '',
            previewDataUrl: mediaUrl,
            serverFileUrl: streamUrl,
            createdAt: createdAt || Date.now(),
          };
        }

        try {
          const binRes = await fetch(streamUrl);
          if (binRes.ok) {
            const fetchedBlob = await binRes.blob();
            const fetchedRecord: StoredChatMedia = {
              mediaId,
              chatId,
              mediaType,
              mimeType: fetchedBlob.type || fallbackMime,
              fileName: fallbackName,
              fileSize: expectedSize || fetchedBlob.size,
              blob: fetchedBlob,
              dataUrl: '',
              previewDataUrl: mediaUrl,
              serverFileUrl: streamUrl,
              createdAt: createdAt || Date.now(),
            };
            await saveMediaToIndexedDB(fetchedRecord);
            return fetchedRecord;
          }
        } catch {
          // Fall through to metadata / chunks
        }
      }
    }

    // 3. Legacy `/api/chat-media/:mediaId` relay fallback
    try {
      const res = await fetch(`/api/chat-media/${encodeURIComponent(mediaId)}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.media?.binaryUrl) {
          return {
            mediaId,
            chatId: data.media.chatId || chatId,
            mediaType: data.media.mediaType || mediaType,
            mimeType: data.media.mimeType || fallbackMime,
            fileName: data.media.fileName || fallbackName,
            fileSize: data.media.fileSize || mediaSize || 0,
            dataUrl: '',
            previewDataUrl: mediaUrl,
            serverFileUrl: data.media.binaryUrl,
            createdAt: data.media.createdAt || createdAt || Date.now(),
          };
        }
        if (data?.media && typeof data.media.dataUrl === 'string') {
          const decodedBlob = await mediaSourceToBlob(
            data.media.dataUrl,
            data.media.mimeType || fallbackMime
          );
          const fetchedRecord: StoredChatMedia = {
            mediaId,
            chatId: data.media.chatId || chatId,
            mediaType: data.media.mediaType || mediaType,
            mimeType: data.media.mimeType || fallbackMime,
            fileName: data.media.fileName || fallbackName,
            fileSize: data.media.fileSize || mediaSize || decodedBlob?.size || 0,
            blob: decodedBlob || undefined,
            dataUrl: decodedBlob ? '' : data.media.dataUrl,
            previewDataUrl: mediaUrl,
            serverFileUrl: streamUrl,
            createdAt: data.media.createdAt || createdAt || Date.now(),
          };
          await saveMediaToIndexedDB(fetchedRecord);
          return fetchedRecord;
        }
      }
    } catch {
      // Continue to Firestore chunks
    }

    // 4. Reassemble medium payloads (<= 8MB) from Firestore media_chunks as native Blob
    const chunkedDataUrl = await downloadFirestoreMediaChunks(chatId, mediaId);
    if (chunkedDataUrl) {
      const decodedBlob = await mediaSourceToBlob(chunkedDataUrl, fallbackMime);
      const chunkRecord: StoredChatMedia = {
        mediaId,
        chatId,
        mediaType,
        mimeType: fallbackMime,
        fileName: fallbackName,
        fileSize: mediaSize || decodedBlob?.size || 0,
        blob: decodedBlob || undefined,
        dataUrl: decodedBlob ? '' : chunkedDataUrl,
        previewDataUrl: mediaUrl,
        serverFileUrl: streamUrl,
        createdAt: createdAt || Date.now(),
      };
      await saveMediaToIndexedDB(chunkRecord);
      return chunkRecord;
    }
  }

  // 5. Direct inline mediaUrl fallback (covers files <= 500KB and compressed image previews)
  if (mediaUrl) {
    const fallbackRecord: StoredChatMedia = {
      mediaId: mediaId || `inline_${createdAt || Date.now()}`,
      chatId,
      mediaType,
      mimeType: fallbackMime,
      fileName: fallbackName,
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
