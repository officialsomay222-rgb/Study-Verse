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

const TEAM_ADMIN_MEDIA_ROOM_REGEX = /^admin_[a-z0-9_-]{1,64}$/;
export const MAX_CHAT_MEDIA_BYTES = 8 * 1024 * 1024; // 8MB max per image/document for Firebase Firestore sync
const SMALL_INLINE_BINARY_BYTES = 420_000; // <= ~420KB embeds directly inside single Firestore msg doc
const FIRESTORE_CHUNK_MAX_BINARY_BYTES = 8 * 1024 * 1024; // <= 8MB syncs via Firestore media_chunks
const MAX_FIRESTORE_CHUNKS = 22;
const MAX_IN_MEMORY_CACHE_BYTES = 1_200_000;

export function isAuthorizedMediaChatId(id?: string | null): boolean {
  const clean = (id || '').trim();
  return TEAM_ADMIN_MEDIA_ROOM_REGEX.test(clean);
}

export function isMediaEnabledForUser(params: {
  myUserId?: string | null;
  activeChatId?: string | null;
}): boolean {
  return (
    isAuthorizedMediaChatId(params.myUserId) ||
    isAuthorizedMediaChatId(params.activeChatId)
  );
}

export function isValidImageSrc(value?: string | null): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed === 'data:,') return false;
  if (trimmed.startsWith('blob:')) return true;
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif|bmp|avif|svg\+xml);base64,[A-Za-z0-9+/=\s]{16,}$/i.test(trimmed)) {
    return true;
  }
  return false;
}

export function getChatMediaServerFileUrl(
  _mediaId: string,
  _fileName?: string,
  _asDownload = false
): string {
  // Pure Firebase mode: server relay disabled
  return '';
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
    perFileMaxMB: 8,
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
  const sourceUrl = record?.dataUrl || record?.previewDataUrl || fallbackUrl || '';
  if (!sourceUrl || !isValidImageSrc(sourceUrl)) {
    if (!sourceUrl || !sourceUrl.startsWith('data:')) return null;
  }
  if (sourceUrl.startsWith('data:')) {
    const decoded = await mediaSourceToBlob(sourceUrl, record?.mimeType);
    if (decoded && decoded.size > 0) {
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
  const isImage = mime.startsWith('image/');

  try {
    const inspectLen = Math.min(blob.size, 1024);
    const ab = await blob.slice(0, inspectLen).arrayBuffer();
    const bytes = new Uint8Array(ab);
    if (bytes.length === 0) return false;

    if (isPdf) {
      for (let i = 0; i <= bytes.length - 5; i++) {
        if (
          bytes[i] === 0x25 &&
          bytes[i + 1] === 0x50 &&
          bytes[i + 2] === 0x44 &&
          bytes[i + 3] === 0x46 &&
          bytes[i + 4] === 0x2d
        ) {
          return true;
        }
      }
      return false;
    }

    // Reject accidental HTML / JSON error pages saved into IndexedDB
    if (!name.endsWith('.json') && !mime.includes('json') && bytes.length >= 6) {
      const prefix = String.fromCharCode(...bytes.slice(0, Math.min(32, bytes.length)))
        .trim()
        .toLowerCase();
      if (
        prefix.startsWith('{"error":') ||
        prefix.startsWith('<!doctype') ||
        prefix.startsWith('<html')
      ) {
        return false;
      }
    }

    if (isImage && !mime.includes('svg')) {
      const probed = await probeMimeFromMagicBytes(blob);
      const declaredImageType = (blob.type || mime || '').toLowerCase();
      if (!probed.startsWith('image/') && !declaredImageType.startsWith('image/')) {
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

  // 3. Check inline dataUrl (e.g. compressed image or <=420KB doc)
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

  // 4. Fetch from Firestore media_chunks (pure Firebase delivery, zero Express relay)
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
): Promise<boolean> {
  if (typeof window === 'undefined') return false;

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

  // Fast synchronous Blob resolution FIRST so mobile browsers keep the click user-gesture token
  if (opts.blob instanceof Blob && opts.blob.size > 0) {
    return downloadBlobForAndroidAndWeb(opts.blob, safeName, {
      inlineDataUrl: opts.dataUrl?.startsWith('data:') ? opts.dataUrl : undefined,
    });
  }

  if (opts.dataUrl && opts.dataUrl.startsWith('data:')) {
    const quickBlob = dataUrlToBlob(opts.dataUrl, safeMime);
    if (quickBlob && quickBlob.size > 0) {
      return downloadBlobForAndroidAndWeb(quickBlob, safeName, {
        inlineDataUrl: opts.dataUrl,
      });
    }
  }

  const verifiedBlob = await fetchAndVerifyMediaBlob({
    mediaId: opts.mediaId,
    chatId: opts.chatId,
    blob: opts.blob,
    dataUrl: opts.dataUrl,
    fileName: safeName,
    mimeType: safeMime,
  });

  if (verifiedBlob) {
    return downloadBlobForAndroidAndWeb(verifiedBlob, safeName, {
      inlineDataUrl: opts.dataUrl?.startsWith('data:') ? opts.dataUrl : undefined,
    });
  }
  return false;
}

async function createCompressedImagePreviewFromFile(
  file: Blob,
  maxDim = 1080
): Promise<string> {
  return compressImageFileLightweight(file, {
    maxDimension: maxDim,
    quality: 0.72,
    maxBytes: 180_000,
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
  timeoutMs = 10_000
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
      markFirestoreWriteQuotaExhausted(15 * 1000);
      return false;
    }
    return true;
  } catch (err) {
    if (isQuotaExhaustedError(err)) {
      markFirestoreWriteQuotaExhausted(60 * 1000);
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
    !isAuthorizedMediaChatId(chatId) ||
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
  if (!isAuthorizedMediaChatId(chatId) || !mediaId) return null;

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
 * Prepares a selected Image or Document file strictly for Firebase Firestore + IndexedDB Direct Chat:
 * - Images & Documents up to 8 MB allowed (videos/audio blocked).
 * - Images compress cleanly <= 180 KB and inline directly inside the Firestore message doc (0 extra chunk writes/reads!).
 * - Documents <= 420 KB inline directly inside the Firestore message doc (0 extra chunk writes/reads!).
 * - Larger files (<= 8 MB) upload cleanly via Firestore `chats/{chatId}/media_chunks`.
 */
export async function prepareAndStoreChatMedia(
  file: File,
  chatId: string,
  options?: { preferredMediaType?: ChatMediaType }
): Promise<StoredChatMedia> {
  if (!isAuthorizedMediaChatId(chatId)) {
    throw new Error('Attachments are restricted to authorized Admin Direct Chat only.');
  }
  if (!file || file.size <= 0) {
    throw new Error('Selected file is empty or unreadable.');
  }
  if (file.size > MAX_CHAT_MEDIA_BYTES) {
    throw new Error('Image or document must be under 8 MB for Firebase sync.');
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
  if (mediaType === 'video' || mediaType === 'audio') {
    throw new Error('Only images and documents (PDF, DOC, XLS, ZIP, TXT) are allowed in Direct Chat.');
  }
  if (
    mediaType === 'file' &&
    options?.preferredMediaType === 'image' &&
    (!file.type || file.type === 'application/octet-stream')
  ) {
    mediaType = 'image';
  }

  const now = Date.now();
  const mediaId = `med_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const defaultExt =
    mediaType === 'image'
      ? '.jpg'
      : cleanMime === 'application/pdf'
      ? '.pdf'
      : '';
  const cleanName = (rawName || `${mediaType}_${now}${defaultExt}`).slice(0, 140);

  let stableBlob = await stabilizePickedBlob(file, cleanMime);

  let smallDataUrl = '';
  let previewDataUrl: string | undefined;

  if (mediaType === 'image') {
    const compressedPreview = await createCompressedImagePreviewFromFile(
      stableBlob,
      1080
    );
    if (isValidImageSrc(compressedPreview) && compressedPreview.length <= 620_000) {
      previewDataUrl = compressedPreview;
      smallDataUrl = compressedPreview;
      const compressedBlob = dataUrlToBlob(compressedPreview, 'image/jpeg');
      if (compressedBlob && compressedBlob.size > 0) {
        stableBlob = compressedBlob;
        cleanMime = compressedBlob.type || 'image/jpeg';
      }
    } else if (stableBlob.size <= SMALL_INLINE_BINARY_BYTES) {
      try {
        const rawUrl = await blobToDataUrl(stableBlob);
        if (isValidImageSrc(rawUrl) && rawUrl.length <= 680_000) {
          smallDataUrl = rawUrl;
          previewDataUrl = rawUrl;
        }
      } catch {
        smallDataUrl = '';
      }
    }
  } else if (stableBlob.size <= SMALL_INLINE_BINARY_BYTES) {
    try {
      const rawDataUrl = await blobToDataUrl(stableBlob);
      if (rawDataUrl && rawDataUrl.length <= 620_000) {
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
    createdAt: now,
  };

  try {
    const saved = await saveMediaToIndexedDB(record);
    if (!saved && stableBlob === file && file.size <= FIRESTORE_CHUNK_MAX_BINARY_BYTES) {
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

  const isFullyInlined =
    (mediaType === 'image' && isValidImageSrc(previewDataUrl)) ||
    Boolean(smallDataUrl && stableBlob.size <= SMALL_INLINE_BINARY_BYTES);

  const payloadBlob = record.blob || stableBlob;
  if (!isFullyInlined && payloadBlob && payloadBlob.size > 0) {
    const uploadPromise = (async () => {
      if (payloadBlob.size > FIRESTORE_CHUNK_MAX_BINARY_BYTES) {
        return false;
      }
      const chunks = await uploadFirestoreMediaChunks(
        chatId,
        mediaId,
        payloadBlob,
        cleanMime,
        now
      ).catch(() => 0);

      if (chunks > 0) {
        record.totalChunks = chunks;
        return true;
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

  return record;
}

/**
 * Resolves a message's media/document attachment strictly from local IndexedDB + Cloud Firestore
 * (zero Express HTTP/HTML pollution, zero unnecessary Firestore reads while scrolling).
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
  const validInlineMediaUrl =
    mediaType === 'image'
      ? isValidImageSrc(mediaUrl)
        ? mediaUrl
        : ''
      : typeof mediaUrl === 'string' && mediaUrl.startsWith('data:')
      ? mediaUrl
      : '';

  if (mediaId) {
    // 1. Check local IndexedDB first (validate blob so corrupted cache never blocks recovery)
    const local = await getMediaFromIndexedDB(mediaId);
    if (local && !local.isPreviewOnly && local.blob instanceof Blob && local.blob.size > 0) {
      const blobOk = await isValidMediaBlob(local.blob, fallbackMime, fallbackName);
      if (blobOk) {
        return {
          ...local,
          mimeType:
            local.mimeType && local.mimeType !== 'application/octet-stream'
              ? local.mimeType
              : fallbackMime,
          previewDataUrl: isValidImageSrc(local.previewDataUrl)
            ? local.previewDataUrl
            : validInlineMediaUrl || undefined,
        };
      }
    } else if (local && local.dataUrl && !local.isPreviewOnly) {
      const urlOk =
        mediaType !== 'image' || isValidImageSrc(local.dataUrl);
      if (urlOk) {
        return {
          ...local,
          mimeType:
            local.mimeType && local.mimeType !== 'application/octet-stream'
              ? local.mimeType
              : fallbackMime,
        };
      }
    }

    // 2. If document OR image already carries valid inline data, return immediately (0 Firestore reads!)
    if (mediaType === 'file' || (mediaType === 'image' && Boolean(validInlineMediaUrl))) {
      return {
        mediaId,
        chatId,
        mediaType,
        mimeType: fallbackMime,
        fileName: fallbackName,
        fileSize: Number(mediaSize || 0),
        dataUrl: mediaType === 'file' && validInlineMediaUrl ? validInlineMediaUrl : '',
        previewDataUrl: validInlineMediaUrl || undefined,
        isPreviewOnly: true,
        createdAt: createdAt || Date.now(),
      };
    }

    // 3. Reassemble missing image / chunked attachment strictly from Firestore media_chunks
    const chunkBlob = await downloadFirestoreMediaChunksAsBlob(
      chatId,
      mediaId,
      fallbackMime
    );
    if (await isValidMediaBlob(chunkBlob, fallbackMime, fallbackName)) {
      const chunkRecord: StoredChatMedia = {
        mediaId,
        chatId,
        mediaType,
        mimeType: chunkBlob!.type || fallbackMime,
        fileName: fallbackName,
        fileSize: mediaSize || chunkBlob!.size,
        blob: chunkBlob!,
        dataUrl: '',
        previewDataUrl: validInlineMediaUrl || undefined,
        createdAt: createdAt || Date.now(),
      };
      await saveMediaToIndexedDB(chunkRecord);
      return chunkRecord;
    }
  }

  // 4. Direct valid inline mediaUrl fallback
  if (validInlineMediaUrl) {
    const fallbackRecord: StoredChatMedia = {
      mediaId: mediaId || `inline_${createdAt || Date.now()}`,
      chatId,
      mediaType,
      mimeType: fallbackMime,
      fileName: fallbackName,
      fileSize: mediaSize || 0,
      dataUrl: validInlineMediaUrl,
      previewDataUrl: validInlineMediaUrl,
      createdAt: createdAt || Date.now(),
    };
    if (mediaId) {
      await saveMediaToIndexedDB(fallbackRecord);
    }
    return fallbackRecord;
  }

  return null;
}
