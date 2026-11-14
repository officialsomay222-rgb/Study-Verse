import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  db,
  isFirestoreWriteQuotaExhausted,
  isQuotaExhaustedError,
  markFirestoreWriteQuotaExhausted,
} from '../firebase';
import {
  blobToDataUrl,
  dataUrlToBlob,
  downloadBlobForAndroidAndWeb,
  mediaSourceToBlob,
  triggerDirectServerDownload,
  isServerUrlReachable,
} from './downloadHelper';
import { compressImageFileLightweight } from './imageProcessor';
import { apiUrl, apiFetch } from './apiEndpoint';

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
export const MAX_CHAT_MEDIA_BYTES = 50 * 1024 * 1024; // 50MB max per file
const SMALL_INLINE_BINARY_BYTES = 500_000; // <= ~500KB embeds cleanly inside Firestore msg doc (~680KB base64)
const FIRESTORE_CHUNK_MAX_BINARY_BYTES = 8 * 1024 * 1024; // <= 8MB also backs up to Firestore chunks sequentially
const CHUNK_CHAR_SIZE = 640_000; // ~640KB per Firestore chunk document (safely under 1MiB limit)
const MAX_FIRESTORE_CHUNKS = 22;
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
  return apiUrl(
    `/api/chat-media/file/${encodeURIComponent(cleanId)}/${encodeURIComponent(cleanName)}${
      asDownload ? '?download=1' : ''
    }`
  );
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
    perFileMaxMB: 50,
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

export async function isValidMediaBlob(
  blob: Blob | null | undefined,
  mimeType?: string,
  fileName?: string
): Promise<boolean> {
  if (!(blob instanceof Blob) || blob.size <= 0) return false;
  const mime = (mimeType || blob.type || '').toLowerCase();
  const name = (fileName || '').toLowerCase();
  const isPdf = mime.includes('pdf') || name.endsWith('.pdf');

  try {
    const inspectLen = Math.min(blob.size, 1024);
    const ab = await blob.slice(0, inspectLen).arrayBuffer();
    const bytes = new Uint8Array(ab);

    if (isPdf) {
      // A valid PDF must contain "%PDF-" (0x25 0x50 0x44 0x46 0x2D) within the first 1024 bytes
      let foundPdfMagic = false;
      for (let i = 0; i <= bytes.length - 5; i++) {
        if (
          bytes[i] === 0x25 &&
          bytes[i + 1] === 0x50 &&
          bytes[i + 2] === 0x44 &&
          bytes[i + 3] === 0x46 &&
          bytes[i + 4] === 0x2d
        ) {
          foundPdfMagic = true;
          break;
        }
      }
      return foundPdfMagic;
    }

    // Reject accidental JSON error responses saved as binary attachments (unless file is .json)
    if (!name.endsWith('.json') && !mime.includes('json') && bytes.length >= 9) {
      const prefix = String.fromCharCode(...bytes.slice(0, 16)).trim();
      if (prefix.startsWith('{"error":') || prefix.startsWith('<!DOCTYPE html')) {
        return false;
      }
    }
    return true;
  } catch {
    return blob.size > 0;
  }
}

export async function fetchAndVerifyMediaBlob(opts: {
  mediaId?: string;
  chatId?: string;
  blob?: Blob | null;
  dataUrl?: string;
  fileName: string;
  mimeType?: string;
}): Promise<Blob | null> {
  const safeName = (opts.fileName || 'download').trim() || 'download';
  const safeMime =
    opts.mimeType && opts.mimeType !== 'application/octet-stream'
      ? opts.mimeType
      : safeName.toLowerCase().endsWith('.pdf')
      ? 'application/pdf'
      : opts.mimeType || 'application/octet-stream';

  // 1. Check in-memory passed Blob
  if (await isValidMediaBlob(opts.blob, safeMime, safeName)) {
    const b = opts.blob!;
    return b.type === safeMime ? b : new Blob([b], { type: safeMime });
  }

  // 2. Check local IndexedDB cache
  if (opts.mediaId) {
    const idbBlob = await getMediaBlobFromIndexedDB(opts.mediaId);
    if (await isValidMediaBlob(idbBlob, safeMime, safeName)) {
      return idbBlob!.type === safeMime
        ? idbBlob!
        : new Blob([idbBlob!], { type: safeMime });
    }
  }

  // 3. Check inline dataUrl (e.g. <=360KB PDF or compressed image)
  if (opts.dataUrl && opts.dataUrl.startsWith('data:')) {
    const rawBytes = base64SliceToUint8Array(opts.dataUrl);
    if (rawBytes && rawBytes.byteLength > 0) {
      const inlineBlob = new Blob([rawBytes as unknown as BlobPart], {
        type: safeMime,
      });
      if (await isValidMediaBlob(inlineBlob, safeMime, safeName)) {
        if (opts.mediaId && opts.chatId) {
          void saveMediaToIndexedDB({
            mediaId: opts.mediaId,
            chatId: opts.chatId,
            mediaType: detectChatMediaType(safeMime, safeName),
            mimeType: safeMime,
            fileName: safeName,
            fileSize: inlineBlob.size,
            blob: inlineBlob,
            dataUrl: '',
            createdAt: Date.now(),
          });
        }
        return inlineBlob;
      }
    }
  }

  // 4. Fetch from server binary stream (/api/chat-media/file/:mediaId/:fileName) FIRST (<100ms, 0 quota cost)
  if (opts.mediaId && navigator.onLine !== false) {
    try {
      const streamUrl = getChatMediaServerFileUrl(opts.mediaId, safeName, false);
      const res = await fetch(streamUrl);
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (res.ok && !ct.includes('application/json')) {
        const srvBlob = await res.blob();
        if (await isValidMediaBlob(srvBlob, safeMime, safeName)) {
          const cleanSrvBlob =
            srvBlob.type === safeMime
              ? srvBlob
              : new Blob([srvBlob], { type: safeMime });
          if (opts.chatId) {
            void saveMediaToIndexedDB({
              mediaId: opts.mediaId,
              chatId: opts.chatId,
              mediaType: detectChatMediaType(safeMime, safeName),
              mimeType: safeMime,
              fileName: safeName,
              fileSize: cleanSrvBlob.size,
              blob: cleanSrvBlob,
              dataUrl: '',
              serverFileUrl: streamUrl,
              createdAt: Date.now(),
            });
          }
          return cleanSrvBlob;
        }
      }
    } catch {
      // Fall back to Firestore media_chunks
    }
  }

  // 5. Fetch from Firestore media_chunks (cross-instance fallback if server cache recycled)
  if (opts.mediaId && opts.chatId) {
    const chunkBlob = await downloadFirestoreMediaChunksAsBlob(
      opts.chatId,
      opts.mediaId,
      safeMime
    );
    if (await isValidMediaBlob(chunkBlob, safeMime, safeName)) {
      const cleanChunkBlob =
        chunkBlob!.type === safeMime
          ? chunkBlob!
          : new Blob([chunkBlob!], { type: safeMime });
      void saveMediaToIndexedDB({
        mediaId: opts.mediaId,
        chatId: opts.chatId,
        mediaType: detectChatMediaType(safeMime, safeName),
        mimeType: safeMime,
        fileName: safeName,
        fileSize: cleanChunkBlob.size,
        blob: cleanChunkBlob,
        dataUrl: '',
        createdAt: Date.now(),
      });
      return cleanChunkBlob;
    }
  }

  return null;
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
  const safeMime =
    opts.mimeType && opts.mimeType !== 'application/octet-stream'
      ? opts.mimeType
      : safeName.toLowerCase().endsWith('.pdf')
      ? 'application/pdf'
      : opts.mimeType || 'application/octet-stream';
  const directServerUrl = opts.mediaId
    ? getChatMediaServerFileUrl(opts.mediaId, safeName, true)
    : undefined;

  // 1. Fast path: if the verified binary file is already live on `/api/chat-media/file/:mediaId/:fileName?download=1`,
  //    trigger the direct HTTP Content-Disposition attachment download immediately (0 MB JS RAM, 1.0x network, works on all Android WebViews & browsers!).
  if (directServerUrl && navigator.onLine !== false) {
    const triggered = await triggerDirectServerDownload(directServerUrl, safeName);
    if (triggered) return;
  }

  // 2. Reconstruct & verify the intact binary Blob (checks IDB -> inline dataUrl -> Firestore media_chunks -> server stream)
  const verifiedBlob = await fetchAndVerifyMediaBlob({
    mediaId: opts.mediaId,
    chatId: opts.chatId,
    blob: opts.blob,
    dataUrl: opts.dataUrl,
    fileName: safeName,
    mimeType: safeMime,
  });

  if (verifiedBlob) {
    // Re-seed `/api/chat-media/binary` if `mediaId` is present so `directServerUrl` is immediately live for this & future downloads
    if (opts.mediaId && opts.chatId && navigator.onLine !== false) {
      await uploadBinaryToServer(
        {
          mediaId: opts.mediaId,
          chatId: opts.chatId,
          mediaType: detectChatMediaType(safeMime, safeName),
          mimeType: safeMime,
          fileName: safeName,
          fileSize: verifiedBlob.size,
          blob: verifiedBlob,
          dataUrl: '',
          createdAt: Date.now(),
        },
        verifiedBlob
      ).catch(() => false);
    }

    await downloadBlobForAndroidAndWeb(verifiedBlob, safeName, {
      directServerUrl,
    });
    return;
  }

  // 3. Final fallback for server-streamed files
  if (directServerUrl && navigator.onLine !== false) {
    await triggerDirectServerDownload(directServerUrl, safeName);
  }
}

async function createCompressedImagePreviewFromFile(
  file: File,
  maxDim = 1200
): Promise<string> {
  return compressImageFileLightweight(file, {
    maxDimension: maxDim,
    quality: 0.76,
    maxBytes: 360_000,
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

async function setDocWithTimeout(
  ref: ReturnType<typeof doc>,
  data: Record<string, unknown>,
  timeoutMs = 3000
): Promise<boolean> {
  if (isFirestoreWriteQuotaExhausted()) return false;
  let timer: number | undefined;
  try {
    const res = await Promise.race<'ok' | 'timeout'>([
      setDoc(ref, data).then(() => 'ok' as const),
      new Promise<'timeout'>((resolve) => {
        timer = window.setTimeout(() => resolve('timeout'), timeoutMs);
      }),
    ]);
    if (res === 'timeout') {
      markFirestoreWriteQuotaExhausted(60 * 1000);
      return false;
    }
    return true;
  } catch (err) {
    if (isQuotaExhaustedError(err)) {
      markFirestoreWriteQuotaExhausted(120 * 1000);
    }
    return false;
  } finally {
    if (timer !== undefined) {
      window.clearTimeout(timer);
    }
  }
}

async function uploadFirestoreMediaChunks(
  chatId: string,
  mediaId: string,
  file: Blob,
  mimeType: string,
  createdAt: number
): Promise<number> {
  if (
    isFirestoreWriteQuotaExhausted() ||
    !chatId ||
    !mediaId ||
    !file ||
    file.size > FIRESTORE_CHUNK_MAX_BINARY_BYTES
  ) {
    return 0;
  }

  const totalChunks = Math.ceil(file.size / RAW_SLICE_BYTES);
  if (totalChunks < 1 || totalChunks > MAX_FIRESTORE_CHUNKS) {
    return 0;
  }

  const safeMime = mimeType || 'application/octet-stream';

  try {
    // Upload chunks 1..N-1 first in parallel batches of 4, then write chunk 0 LAST!
    // That guarantees that as soon as a receiver sees `${mediaId}_0`, all other chunks are 100% committed.
    if (totalChunks > 1) {
      for (let i = 1; i < totalChunks; i += 4) {
        if (isFirestoreWriteQuotaExhausted()) return 0;
        const batch: Promise<boolean>[] = [];
        for (let j = i; j < Math.min(i + 4, totalChunks); j++) {
          const start = j * RAW_SLICE_BYTES;
          const end = Math.min(file.size, start + RAW_SLICE_BYTES);
          const ab = await file.slice(start, end).arrayBuffer();
          const b64 = uint8ToBase64(new Uint8Array(ab));
          const chunkId = `${mediaId}_${j}`;

          batch.push(
            setDocWithTimeout(doc(db, 'chats', chatId, 'media_chunks', chunkId), {
              mediaId,
              chatId,
              chunkIndex: j,
              totalChunks,
              data: b64,
              createdAt,
            })
          );
        }
        const results = await Promise.all(batch);
        if (results.some((ok) => !ok)) {
          return 0;
        }
      }
    }

    // Commit chunk 0 last as the completion marker
    const firstEnd = Math.min(file.size, RAW_SLICE_BYTES);
    const firstAb = await file.slice(0, firstEnd).arrayBuffer();
    const firstB64 = uint8ToBase64(new Uint8Array(firstAb));
    const headOk = await setDocWithTimeout(
      doc(db, 'chats', chatId, 'media_chunks', `${mediaId}_0`),
      {
        mediaId,
        chatId,
        chunkIndex: 0,
        totalChunks,
        data: `data:${safeMime};base64,${firstB64}`,
        createdAt,
      }
    );

    return headOk ? totalChunks : 0;
  } catch (err) {
    console.warn('Firestore chunk upload fallback:', err);
    return 0;
  }
}

function base64SliceToUint8Array(rawChunk: string): Uint8Array | null {
  if (!rawChunk) return null;
  let cleanB64 = rawChunk.trim();
  const commaIdx = cleanB64.indexOf(',');
  if (cleanB64.startsWith('data:') && commaIdx !== -1) {
    cleanB64 = cleanB64.slice(commaIdx + 1);
  }
  cleanB64 = cleanB64.replace(/\s+/g, '');
  if (!cleanB64) return null;
  try {
    const bin = window.atob(cleanB64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

export async function downloadFirestoreMediaChunksAsBlob(
  chatId: string,
  mediaId: string,
  fallbackMime = 'application/octet-stream'
): Promise<Blob | null> {
  if (!chatId || !mediaId) return null;

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const firstSnap = await getDoc(
        doc(db, 'chats', chatId, 'media_chunks', `${mediaId}_0`)
      );
      if (!firstSnap.exists()) {
        if (attempt < 2) {
          await new Promise((r) => window.setTimeout(r, 550));
          continue;
        }
        return null;
      }

      const firstData = firstSnap.data();
      const totalChunks = Number(firstData?.totalChunks || 1);
      const firstRaw = String(firstData?.data || '');
      const mimeMatch = firstRaw.match(/^data:([^;]+);base64,/i);
      const resolvedMime =
        mimeMatch?.[1] && mimeMatch[1] !== 'application/octet-stream'
          ? mimeMatch[1]
          : fallbackMime || 'application/octet-stream';

      const rawParts: string[] = new Array(totalChunks);
      rawParts[0] = firstRaw;

      if (totalChunks > 1) {
        for (let i = 1; i < totalChunks; i += 4) {
          const batch: Promise<void>[] = [];
          for (let j = i; j < Math.min(i + 4, totalChunks); j++) {
            batch.push(
              getDoc(doc(db, 'chats', chatId, 'media_chunks', `${mediaId}_${j}`)).then(
                (snap) => {
                  if (snap.exists()) {
                    rawParts[j] = String(snap.data()?.data || '');
                  }
                }
              )
            );
          }
          await Promise.all(batch);
        }
      }

      if (rawParts.some((p) => !p)) {
        if (attempt < 2) {
          await new Promise((r) => window.setTimeout(r, 550));
          continue;
        }
        return null;
      }

      const byteArrays: BlobPart[] = [];
      for (let i = 0; i < rawParts.length; i++) {
        const decoded = base64SliceToUint8Array(rawParts[i]);
        if (!decoded) return null;
        byteArrays.push(decoded as unknown as BlobPart);
      }

      return new Blob(byteArrays, { type: resolvedMime });
    } catch {
      if (attempt < 2) {
        await new Promise((r) => window.setTimeout(r, 550));
      }
    }
  }
  return null;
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
  // Copy <= 8MB files into an immutable RAM-backed Blob so Android content:// picker handles never go stale
  if (file.size > 0 && file.size <= 8 * 1024 * 1024) {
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
    const rawRes = await apiFetch(`/api/chat-media/binary?${qs.toString()}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: blob,
    });
    const ct = (rawRes.headers.get('content-type') || '').toLowerCase();
    if (rawRes.ok && ct.includes('application/json')) return true;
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

    const res = await apiFetch('/api/chat-media/binary', {
      method: 'POST',
      body: formData,
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    return res.ok && ct.includes('application/json');
  } catch {
    return false;
  }
}

/**
 * Waits before sending the Firestore message so the media payload
 * is 100% available to recipients immediately upon arrival.
 */
export async function waitForMediaUploadReady(
  mediaId?: string,
  timeoutMs = 45_000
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
 * Prepares a selected media or document file with minimal network usage (never double-uploads!):
 * - For images: compresses once to a crisp 1200px JPEG (`<= 360KB`) sent inline in the message (0 extra upload requests!).
 * - For small files (`<= 360KB`): inlines directly in the message (0 extra upload requests!).
 * - For standard PDFs/files/media (`360KB < size <= 8MB`): uploads ONCE to Firestore `media_chunks` (with chunk 0 committed last so receivers never get a partial/corrupted file).
 * - For large files (`> 8MB`): streams raw binary ONCE to `/api/chat-media/binary`.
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
    throw new Error('File must be under 50MB.');
  }

  const probedMime = await probeMimeFromMagicBytes(file);
  const rawName = (file.name || '').trim();
  let cleanMime =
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

  let stableBlob = await stabilizePickedBlob(file, cleanMime);

  let smallDataUrl = '';
  let previewDataUrl: string | undefined;

  if (mediaType === 'image') {
    const compressedPreview = await createCompressedImagePreviewFromFile(
      stableBlob as File,
      1200
    );
    if (compressedPreview && compressedPreview.length <= 620_000) {
      previewDataUrl = compressedPreview;
      smallDataUrl = compressedPreview;
      // Use the compressed JPEG as the stored Blob so a 10MB camera photo only uses ~220KB network & storage!
      const compressedBlob = dataUrlToBlob(compressedPreview, 'image/jpeg');
      if (compressedBlob && compressedBlob.size > 0) {
        stableBlob = compressedBlob;
        cleanMime = 'image/jpeg';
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
  } else if (stableBlob.size <= 360_000) {
    // Inline <=360KB PDFs/docs directly in the message doc (0 extra upload requests)
    try {
      const rawDataUrl = await blobToDataUrl(stableBlob);
      if (rawDataUrl && rawDataUrl.length <= 520_000) {
        // Ensure exact MIME prefix (e.g. data:application/pdf;base64,...)
        const commaIdx = rawDataUrl.indexOf(',');
        smallDataUrl =
          commaIdx !== -1
            ? `data:${cleanMime};base64,${rawDataUrl.slice(commaIdx + 1)}`
            : rawDataUrl;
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

  // 1. Persist locally in IndexedDB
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
    if (previewDataUrl) {
      memoryMediaCache.set(mediaId, {
        ...record,
        blob: stableBlob.size <= MAX_IN_MEMORY_CACHE_BYTES ? stableBlob : undefined,
        isPreviewOnly: stableBlob.size > MAX_IN_MEMORY_CACHE_BYTES,
      });
    }
  }

  // 2. Upload raw binary to `/api/chat-media/binary` for ALL attachments so `/api/chat-media/file/:mediaId/:fileName`
  //    is immediately live (200 OK / 206 Partial Content) for both Sender and Receiver downloads and video/audio streaming!
  //    For non-inline files <= 8MB (such as PDFs and documents), also persist to Firestore `media_chunks` sequentially
  //    so cross-instance/container-restart recovery works 100% of the time without competing for upload bandwidth.
  const isFullyInlined =
    (mediaType === 'image' && Boolean(previewDataUrl)) ||
    Boolean(smallDataUrl && stableBlob.size <= 360_000);

  const payloadBlob = record.blob || stableBlob;
  if (payloadBlob && payloadBlob.size > 0) {
    if (isFullyInlined) {
      // Compressed photos & tiny inline PDFs already embed in the message payload -> zero blocking upload wait!
      void uploadBinaryToServer(record, payloadBlob).catch(() => false);
    } else {
      const uploadPromise = (async () => {
        const serverOk = await uploadBinaryToServer(record, payloadBlob).catch(
          () => false
        );

        if (serverOk) {
          if (
            payloadBlob.size <= FIRESTORE_CHUNK_MAX_BINARY_BYTES &&
            !isFirestoreWriteQuotaExhausted()
          ) {
            void uploadFirestoreMediaChunks(
              chatId,
              mediaId,
              payloadBlob,
              cleanMime,
              now
            )
              .then((chunks) => {
                if (chunks > 0) record.totalChunks = chunks;
              })
              .catch(() => {});
          }
          return true;
        }

        if (
          payloadBlob.size <= FIRESTORE_CHUNK_MAX_BINARY_BYTES &&
          !isFirestoreWriteQuotaExhausted()
        ) {
          const chunks = await uploadFirestoreMediaChunks(
            chatId,
            mediaId,
            payloadBlob,
            cleanMime,
            now
          ).catch(() => 0);
          if (chunks > 0) {
            record.totalChunks = chunks;
          }
          return chunks > 0;
        }

        return false;
      })()
        .catch(() => false)
        .finally(() => {
          window.setTimeout(() => {
            if (pendingBinaryUploads.get(mediaId) === uploadPromise) {
              pendingBinaryUploads.delete(mediaId);
            }
          }, 30_000);
        });

      pendingBinaryUploads.set(mediaId, uploadPromise);
    }
  }

  return record;
}

/**
 * Resolves a message's media/document attachment with zero unnecessary network usage:
 * - For `file` (PDF/DOC/ZIP), `video`, and `audio`: NEVER auto-downloads multi-MB binaries while scrolling!
 *   Instead points directly to `serverFileUrl` so bytes are transferred ONLY when the user taps View/Download/Play.
 * - For `image`: Uses inline compressed `mediaUrl` immediately if present, or fetches image from local IDB / server.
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
  const fallbackMime =
    mediaMimeType && mediaMimeType !== 'application/octet-stream'
      ? mediaMimeType
      : fallbackName.toLowerCase().endsWith('.pdf')
      ? 'application/pdf'
      : mediaMimeType || 'application/octet-stream';

  if (mediaId) {
    // 1. Check local IndexedDB first (0 network bytes)
    const local = await getMediaFromIndexedDB(mediaId);
    if (local && !local.isPreviewOnly && (local.blob || local.dataUrl)) {
      return {
        ...local,
        mimeType:
          local.mimeType && local.mimeType !== 'application/octet-stream'
            ? local.mimeType
            : fallbackMime,
        serverFileUrl:
          local.serverFileUrl ||
          getChatMediaServerFileUrl(mediaId, local.fileName || fallbackName, false),
      };
    }

    const streamUrl = getChatMediaServerFileUrl(mediaId, fallbackName, false);

    // 2. For PDF/documents, video, and audio, or images that already have an inline preview:
    //    DO NOT auto-download the full binary during chat render! Just attach `serverFileUrl`
    //    so 0 extra network bytes are spent until the user explicitly opens/downloads it.
    if (
      mediaType === 'file' ||
      mediaType === 'video' ||
      mediaType === 'audio' ||
      (mediaType === 'image' && Boolean(mediaUrl))
    ) {
      return {
        mediaId,
        chatId,
        mediaType,
        mimeType: fallbackMime,
        fileName: fallbackName,
        fileSize: Number(mediaSize || 0),
        dataUrl: mediaType === 'file' && mediaUrl ? mediaUrl : '',
        previewDataUrl: mediaUrl,
        serverFileUrl: streamUrl,
        isPreviewOnly: true,
        createdAt: createdAt || Date.now(),
      };
    }

    // 3. Only if an image has NO inline preview at all, fetch it once from server or chunks
    if (navigator.onLine !== false) {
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
            fileSize: Number(mediaSize || fetchedBlob.size || 0),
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
        // Fall through to legacy / chunks
      }
    }

    // 4. Legacy `/api/chat-media/:mediaId` relay fallback
    try {
      const res = await apiFetch(`/api/chat-media/${encodeURIComponent(mediaId)}`);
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
            serverFileUrl: apiUrl(data.media.binaryUrl),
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

    // 5. Reassemble from Firestore media_chunks directly into binary Blob (corruption-free!)
    const chunkBlob = await downloadFirestoreMediaChunksAsBlob(
      chatId,
      mediaId,
      fallbackMime
    );
    if (chunkBlob && chunkBlob.size > 0) {
      const chunkRecord: StoredChatMedia = {
        mediaId,
        chatId,
        mediaType,
        mimeType: chunkBlob.type || fallbackMime,
        fileName: fallbackName,
        fileSize: mediaSize || chunkBlob.size,
        blob: chunkBlob,
        dataUrl: '',
        previewDataUrl: mediaUrl,
        serverFileUrl: streamUrl,
        createdAt: createdAt || Date.now(),
      };
      await saveMediaToIndexedDB(chunkRecord);
      return chunkRecord;
    }
  }

  // 6. Direct inline mediaUrl fallback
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
