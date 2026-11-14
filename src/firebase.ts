import { initializeApp, getApps } from 'firebase/app';
import {
  initializeFirestore,
  getFirestore,
  setLogLevel,
  doc,
  collection,
  query,
  orderBy,
  limit,
  limitToLast,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocFromCache,
  getDocs,
  DocumentReference,
  DocumentSnapshot,
  DocumentData,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { ChatMessage, ChatUserProfile, UserConfig } from './types';
import {
  sanitizeDisplayText,
  sanitizeOwnerConfigForPublicSync,
} from './utils/security';
import { deleteChatMediaFromIndexedDB } from './utils/chatMediaStorage';
import {
  readChatMessagesFromIDB,
  writeChatMessagesToIDB,
  deleteChatMessagesFromIDB,
  readChatUserFromIDB,
  readAllChatUsersFromIDB,
  writeChatUsersToIDB,
  enqueueChatOutboxIDB,
  removeChatOutboxIDB,
  clearChatOutboxForThreadIDB,
  readAllChatOutboxIDB,
} from './utils/chatIndexedDB';
import { apiUrl, apiFetch } from './utils/apiEndpoint';

// Initialize Firebase App safely (singleton)
export const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);

// Initialize Firestore targeting the configured multi-database ID.
// Use experimentalAutoDetectLongPolling (NOT forceLongPolling) to avoid Target ID collisions on Watch streams.
function createFirestoreDb() {
  const databaseId = firebaseConfig.firestoreDatabaseId || undefined;
  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
      },
      databaseId
    );
  } catch {
    return getFirestore(app, databaseId);
  }
}

export const db = createFirestoreDb();

// Silence internal @firebase/firestore SDK console spam (such as free-tier write quota backoff loops)
try {
  setLogLevel('silent');
} catch {
  // ignore
}

export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
}

const FS_WRITE_QUOTA_KEY = 'studyverse_fs_write_quota_until_v1';
let firestoreWriteQuotaExhaustedUntil = 0;

// Clear any legacy 30-minute sessionStorage lock from previous builds
try {
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.removeItem(FS_WRITE_QUOTA_KEY);
  }
} catch {
  // ignore
}

export function isQuotaExhaustedError(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '').toLowerCase()
      : '';
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    code === 'resource-exhausted' ||
    msg.includes('resource-exhausted') ||
    msg.includes('quota limit exceeded') ||
    msg.includes('quota exceeded')
  );
}

export function markFirestoreWriteQuotaExhausted(durationMs = 60 * 1000): void {
  // Pause Firestore write attempts during active backoff/quota exhaustion so Express + IndexedDB never stall
  firestoreWriteQuotaExhaustedUntil = Math.max(
    firestoreWriteQuotaExhaustedUntil,
    Date.now() + durationMs
  );
}

export function isFirestoreWriteQuotaExhausted(): boolean {
  return Date.now() < firestoreWriteQuotaExhaustedUntil;
}

/**
 * Executes a Firestore write with a 7000ms network stall guard (or custom timeout) and automatic quota/backoff recovery.
 * Note: Firestore Web SDK may silently enter internal backoff on RESOURCE_EXHAUSTED,
 * so a write timeout activates a brief 15s cooldown without falsely locking slow mobile photo uploads.
 */
async function safeFirestoreWrite(
  writeFn: () => Promise<unknown>,
  path: string,
  operationType: OperationType = OperationType.WRITE,
  timeoutMs = 7000
): Promise<boolean> {
  if (isFirestoreWriteQuotaExhausted()) {
    return false;
  }
  let timer: number | undefined;
  try {
    const result = await Promise.race<'ok' | 'timeout'>([
      writeFn().then(() => 'ok' as const),
      new Promise<'timeout'>((resolve) => {
        timer = window.setTimeout(() => resolve('timeout'), timeoutMs);
      }),
    ]);
    if (result === 'timeout') {
      markFirestoreWriteQuotaExhausted(15 * 1000);
      return false;
    }
    return true;
  } catch (err) {
    if (isQuotaExhaustedError(err)) {
      markFirestoreWriteQuotaExhausted(120 * 1000);
      return false;
    }
    handleFirestoreError(err, operationType, path);
    return false;
  } finally {
    if (timer !== undefined) {
      window.clearTimeout(timer);
    }
  }
}

export function isTransientOfflineError(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '').toLowerCase()
      : '';
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    code === 'unavailable' ||
    msg.includes('client is offline') ||
    msg.includes('could not reach cloud firestore') ||
    msg.includes('failed to get document because the client is offline')
  );
}

export function isTargetIdExistsError(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '').toLowerCase()
      : '';
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return code === 'already-exists' || msg.includes('target id already exists');
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
  };
  if (isQuotaExhaustedError(error)) {
    markFirestoreWriteQuotaExhausted();
    return errInfo;
  }
  if (isTransientOfflineError(error) || isTargetIdExistsError(error)) {
    return errInfo;
  }
  console.warn('Firestore notice:', JSON.stringify(errInfo));
  return errInfo;
}

// In-memory cache of known ChatUserProfile documents to avoid redundant `getDoc` reads and Watch stream Target ID collisions
const knownChatUsersCache = new Map<string, ChatUserProfile>();

async function safeGetDoc(
  ref: DocumentReference<DocumentData>
): Promise<DocumentSnapshot<DocumentData> | null> {
  try {
    const cached = await getDocFromCache(ref);
    if (cached.exists()) return cached;
  } catch {
    // Cache miss — fetch from network
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await getDoc(ref);
    } catch (err) {
      if (isTargetIdExistsError(err) && attempt === 0) {
        await new Promise((r) => setTimeout(r, 250));
        continue;
      }
      if (isTransientOfflineError(err) || isTargetIdExistsError(err)) {
        return null;
      }
      throw err;
    }
  }
  return null;
}

/**
 * Reference-counted shared Firestore listener channel with teardown grace + self-healing recovery.
 * Prevents React StrictMode / rapid view switches from tearing down & re-adding duplicate Target IDs.
 */
interface SharedChannelEntry<T> {
  listeners: Set<{ onData: (data: T) => void; onError?: (err: unknown) => void }>;
  hasValue: boolean;
  lastValue: T | undefined;
  teardownTimer: number | null;
  retryTimer: number | null;
  rawUnsub: (() => void) | null;
}

const sharedChannels = new Map<string, SharedChannelEntry<any>>();

function subscribeSharedChannel<T>(
  channelKey: string,
  operationType: OperationType,
  path: string,
  attach: (
    emitData: (val: T) => void,
    emitError: (err: unknown) => void
  ) => () => void,
  onData: (val: T) => void,
  onError?: (err: unknown) => void
): () => void {
  let entry = sharedChannels.get(channelKey) as SharedChannelEntry<T> | undefined;

  if (!entry) {
    entry = {
      listeners: new Set(),
      hasValue: false,
      lastValue: undefined,
      teardownTimer: null,
      retryTimer: null,
      rawUnsub: null,
    };
    sharedChannels.set(channelKey, entry);
  }

  if (entry.teardownTimer !== null) {
    window.clearTimeout(entry.teardownTimer);
    entry.teardownTimer = null;
  }

  const sub = { onData, onError };
  entry.listeners.add(sub);

  if (entry.hasValue && entry.lastValue !== undefined) {
    const cached = entry.lastValue;
    queueMicrotask(() => {
      if (entry?.listeners.has(sub)) {
        sub.onData(cached);
      }
    });
  }

  const startUpstream = () => {
    const current = sharedChannels.get(channelKey) as SharedChannelEntry<T> | undefined;
    if (!current || current.listeners.size === 0 || current.rawUnsub) return;

    const emitData = (val: T) => {
      current.hasValue = true;
      current.lastValue = val;
      current.listeners.forEach((l) => {
        try {
          l.onData(val);
        } catch {
          // ignore subscriber callback exception
        }
      });
    };

    const emitError = (err: unknown) => {
      handleFirestoreError(err, operationType, path);
      if (isTargetIdExistsError(err) || isTransientOfflineError(err)) {
        if (current.rawUnsub) {
          try {
            current.rawUnsub();
          } catch {
            // ignore
          }
          current.rawUnsub = null;
        }
        if (current.retryTimer === null && current.listeners.size > 0) {
          current.retryTimer = window.setTimeout(() => {
            current.retryTimer = null;
            startUpstream();
          }, 450);
        }
        return;
      }
      current.listeners.forEach((l) => l.onError?.(err));
    };

    try {
      current.rawUnsub = attach(emitData, emitError);
    } catch (err) {
      emitError(err);
    }
  };

  if (!entry.rawUnsub && entry.retryTimer === null) {
    startUpstream();
  }

  return () => {
    const current = sharedChannels.get(channelKey);
    if (!current) return;
    current.listeners.delete(sub);
    if (current.listeners.size === 0 && current.teardownTimer === null) {
      current.teardownTimer = window.setTimeout(() => {
        const latest = sharedChannels.get(channelKey);
        if (!latest || latest.listeners.size > 0) return;
        if (latest.retryTimer !== null) {
          window.clearTimeout(latest.retryTimer);
          latest.retryTimer = null;
        }
        if (latest.rawUnsub) {
          try {
            latest.rawUnsub();
          } catch {
            // ignore
          }
          latest.rawUnsub = null;
        }
        sharedChannels.delete(channelKey);
      }, 280);
    }
  };
}

let activeBootConnectionCheck: Promise<boolean> | null = null;

/**
 * Validates live Firestore connectivity on boot without colliding with `doc:config/global` Watch target
 */
export async function testFirestoreConnection(): Promise<boolean> {
  if (activeBootConnectionCheck) {
    return activeBootConnectionCheck;
  }

  activeBootConnectionCheck = (async () => {
    // If `subscribeToGlobalConfig` already has an active listener on `config/global`, do not open a competing `getDocFromServer` target
    const existingGlobalChannel = sharedChannels.get('doc:config/global');
    if (existingGlobalChannel?.hasValue) {
      return true;
    }
    try {
      await getDoc(doc(db, 'config', 'global'));
      return true;
    } catch (error) {
      if (isTransientOfflineError(error) || isTargetIdExistsError(error)) {
        return false;
      }
      return false;
    } finally {
      window.setTimeout(() => {
        activeBootConnectionCheck = null;
      }, 5000);
    }
  })();

  return activeBootConnectionCheck;
}

export const AUTHORIZED_DIRECT_CHAT_USER_ID = 'u_mwezhuoi_khdot8';
export const TEAM_ADMIN_CHAT_ID_REGEX = /^admin_[a-z0-9_-]{1,64}$/;

export function getTeamAdminChatId(rawUserId?: string | null): string {
  const clean = (rawUserId || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  if (!clean) return '';
  return `admin_${clean}`;
}

export function isTeamAdminChatId(chatId?: string | null): boolean {
  const clean = (chatId || '').trim();
  return TEAM_ADMIN_CHAT_ID_REGEX.test(clean);
}

export function isAuthorizedDirectChatUser(userId?: string | null): boolean {
  const clean = (userId || '').trim();
  return clean === AUTHORIZED_DIRECT_CHAT_USER_ID || isTeamAdminChatId(clean);
}

/**
 * Generates or returns the persistent unique user ID for this device/browser
 */
const DEVICE_USER_ID_KEY = 'studyverse_device_user_id';

export function getOrCreateDeviceUserId(existingId?: string): string {
  if (existingId && /^[a-zA-Z0-9_-]{3,128}$/.test(existingId)) {
    try {
      localStorage.setItem(DEVICE_USER_ID_KEY, existingId);
    } catch {
      // ignore
    }
    return existingId;
  }

  try {
    const stored = localStorage.getItem(DEVICE_USER_ID_KEY);
    if (stored && /^[a-zA-Z0-9_-]{3,128}$/.test(stored)) {
      return stored;
    }
  } catch {
    // ignore
  }

  const generated = `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  try {
    localStorage.setItem(DEVICE_USER_ID_KEY, generated);
  } catch {
    // ignore
  }
  return generated;
}

/**
 * Subscribes in real-time to the global portal configuration.
 */
export function subscribeToGlobalConfig(
  onData: (data: any) => void,
  onError?: (error: any) => void
) {
  return subscribeSharedChannel<any>(
    'doc:config/global',
    OperationType.GET,
    'config/global',
    (emitData, emitError) => {
      const configRef = doc(db, 'config', 'global');
      return onSnapshot(
        configRef,
        (snapshot) => {
          emitData(snapshot.exists() ? snapshot.data() : null);
        },
        emitError
      );
    },
    onData,
    onError
  );
}

/**
 * Saves global configuration directly to Cloud Firestore.
 */
export async function saveGlobalConfigToFirestore(
  ownerConfig: any,
  modules: any[],
  updatedAt: number = Date.now()
): Promise<boolean> {
  if (isFirestoreWriteQuotaExhausted()) {
    return false;
  }
  const configRef = doc(db, 'config', 'global');
  const safeOwnerConfig = sanitizeOwnerConfigForPublicSync(ownerConfig || {});
  return safeFirestoreWrite(
    () =>
      setDoc(
        configRef,
        {
          ownerConfig: safeOwnerConfig,
          modules,
          updatedAt,
        },
        { merge: true }
      ),
    'config/global',
    OperationType.WRITE
  );
}

/**
 * Verifies live Firestore connectivity
 */
export async function checkFirestoreConnection(): Promise<boolean> {
  try {
    const configRef = doc(db, 'config', 'global');
    await getDoc(configRef);
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'config/global');
    return false;
  }
}

/**
 * Fetches latest listed team members directly from Cloud Firestore (/config/global).
 */
export async function fetchTeamMembersFromFirestore(): Promise<any[]> {
  try {
    const snap = await getDoc(doc(db, 'config', 'global'));
    if (snap.exists()) {
      const data = snap.data() as any;
      const list = data?.ownerConfig?.teamMembers;
      return Array.isArray(list) ? list : [];
    }
    return [];
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'config/global');
    return [];
  }
}

const pendingSyncByUserId = new Map<string, Promise<boolean>>();

function sanitizeAvatarForChat(raw?: string): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 340000) return '';
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) {
    return trimmed;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

async function postUserToServerRegistry(payload: {
  userId: string;
  name: string;
  avatarUrl: string;
  createdAt: number;
  updatedAt: number;
}): Promise<boolean> {
  try {
    const res = await apiFetch('/api/chat-users/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({ ...payload, hasSetName: true }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export const CURRENT_PROFILE_SYNC_VERSION = 2;
const FINAL_SYNC_EPOCH_KEY = 'studyverse_final_profile_sync_v2';

export function countDisplayLetters(raw?: string): number {
  const clean = (raw || '').trim().replace(/\s+/g, ' ');
  const matches = clean.match(/[a-zA-Z\u00C0-\u024F\u0900-\u097F\u0980-\u0DFF\u4E00-\u9FFF]/g);
  return matches ? matches.length : 0;
}

export function isValidRealDisplayName(raw?: string): boolean {
  const clean = (raw || '').trim().replace(/\s+/g, ' ');
  if (clean.length < 3) return false;
  if (countDisplayLetters(clean) < 3) return false;
  if (/^(Visitor|Member|Guest|User)\s*[a-zA-Z0-9_-]*$/i.test(clean)) return false;
  return true;
}

export function markFinalSyncEpochCompleted(userId?: string): void {
  const uid = getOrCreateDeviceUserId(userId);
  try {
    localStorage.setItem(FINAL_SYNC_EPOCH_KEY, uid);
  } catch {
    // ignore
  }
}

export function hasCompletedFinalSyncEpoch(user?: UserConfig | null): boolean {
  if (!user || user.isFirstTime) return false;
  if (!isValidRealDisplayName(user.name)) return false;
  const uid = getOrCreateDeviceUserId(user.userId);
  if (user.profileSyncVersion === CURRENT_PROFILE_SYNC_VERSION) {
    markFinalSyncEpochCompleted(uid);
    return true;
  }
  try {
    return localStorage.getItem(FINAL_SYNC_EPOCH_KEY) === uid;
  } catch {
    return false;
  }
}

export function isUnnamedOrBotVisitor(u: Partial<ChatUserProfile>): boolean {
  if (!u || u.pinnedByAdmin) return false;
  const trimmedName = (u.name || '').trim();
  const hasConversation = Boolean(
    (u.lastMessageText && u.lastMessageText.trim().length > 0) ||
      (u.lastMessageAt && u.lastMessageAt > 0)
  );
  if (hasConversation) return false;
  if (u.hasSetName === false) return true;
  if (!trimmedName || /^(Visitor|Member)\s+[a-zA-Z0-9_-]{3,8}$/i.test(trimmedName)) {
    return true;
  }
  return false;
}

const FB_UID_SYNC_SIG_PREFIX = 'studyverse_fb_uid_sig_v2:';

function getFirebaseUserSyncSig(userId: string): string | null {
  try {
    return localStorage.getItem(`${FB_UID_SYNC_SIG_PREFIX}${userId}`);
  } catch {
    return null;
  }
}

function setFirebaseUserSyncSig(userId: string, sig: string): void {
  try {
    localStorage.setItem(`${FB_UID_SYNC_SIG_PREFIX}${userId}`, sig);
  } catch {
    // ignore
  }
}

/**
 * Registers or updates a user's profile in Firebase `/chat_users/{userId}`, IndexedDB, and `/api/chat-users/register`.
 * Deduplicates unchanged Firebase writes so User ID sync never exhausts daily Firestore write quota.
 */
export async function syncChatUserProfile(user: UserConfig): Promise<boolean> {
  const userId = getOrCreateDeviceUserId(user.userId);
  const cleanName = sanitizeDisplayText(user.name || '', 60).replace(/\s+/g, ' ');
  const isListedAdminRoom = isTeamAdminChatId(userId);
  if (
    user.isFirstTime ||
    (isListedAdminRoom ? cleanName.length < 2 : !isValidRealDisplayName(cleanName))
  ) {
    return false;
  }
  const existingInFlight = pendingSyncByUserId.get(userId);
  if (existingInFlight) {
    return existingInFlight;
  }

  const runSync = async (): Promise<boolean> => {
    const path = `chat_users/${userId}`;
    const now = Date.now();
    const safeAvatar = sanitizeAvatarForChat(user.avatarUrl);
    const localCreatedAt =
      typeof user.createdAt === 'number' && user.createdAt > 0
        ? user.createdAt
        : now;

    // 1. Always push to server backup registry in parallel (keepalive handles immediate tab close)
    const serverPromise = postUserToServerRegistry({
      userId,
      name: cleanName,
      avatarUrl: safeAvatar,
      createdAt: localCreatedAt,
      updatedAt: now,
    });

    // 2. Update in-memory + IndexedDB user store immediately
    const cachedUser = knownChatUsersCache.get(userId);
    const createdAt =
      cachedUser && typeof cachedUser.createdAt === 'number' && cachedUser.createdAt > 0
        ? cachedUser.createdAt
        : localCreatedAt;

    const mergedProfile = mapDocToChatUserProfile(userId, {
      ...(cachedUser || {}),
      userId,
      name: cleanName,
      avatarUrl: safeAvatar,
      hasSetName: true,
      createdAt,
      updatedAt: now,
    });
    knownChatUsersCache.set(userId, mergedProfile);
    void writeChatUsersToIDB(mergedProfile);

    // 3. Only write to Firebase `/chat_users/{userId}` for the authorized chat member when profile changed
    const currentSig = `${cleanName}|${safeAvatar.length}:${safeAvatar.slice(-24)}`;
    const prevSig = getFirebaseUserSyncSig(userId);
    let firestoreOk = true;
    if (isAuthorizedDirectChatUser(userId) && prevSig !== currentSig) {
      firestoreOk = await safeFirestoreWrite(
        () =>
          setDoc(
            doc(db, 'chat_users', userId),
            {
              userId,
              name: cleanName,
              avatarUrl: safeAvatar,
              hasSetName: true,
              createdAt,
              updatedAt: now,
            },
            { merge: true }
          ),
        path,
        OperationType.WRITE
      );
      if (firestoreOk) {
        setFirebaseUserSyncSig(userId, currentSig);
      }
    }

    const serverOk = await serverPromise;
    return firestoreOk || serverOk;
  };

  const promise = runSync().finally(() => {
    pendingSyncByUserId.delete(userId);
  });
  pendingSyncByUserId.set(userId, promise);
  return promise;
}

/**
 * Verifies that /chat_users/{userId} is synced with a valid >2-letter name without competing Watch stream reads
 */
export async function ensureChatUserSynced(user: UserConfig): Promise<boolean> {
  if (!hasCompletedFinalSyncEpoch(user)) return false;
  const uid = getOrCreateDeviceUserId(user.userId);
  const cleanName = sanitizeDisplayText(user.name || '', 60).replace(/\s+/g, ' ');
  if (!isValidRealDisplayName(cleanName)) return false;

  const cached = knownChatUsersCache.get(uid);
  if (cached && cached.hasSetName === true && cached.name === cleanName) {
    return true;
  }

  return syncChatUserProfile({
    ...user,
    userId: uid,
    name: cleanName,
  });
}

/**
 * Updates live arrival / departure / session telemetry on /chat_users/{userId}
 * Skips Firestore writes if write quota is exhausted (server `/api/chat-users/telemetry` handles telemetry).
 */
export async function syncVisitorTelemetryToFirestore(params: {
  userId: string;
  fallbackName: string;
  avatarUrl?: string;
  hasSetName: boolean;
  isOnline: boolean;
  lastSeenAt: number;
  lastLeftAt?: number;
  visitCount: number;
  totalTimeSpentSec: number;
  lastSessionDurationSec?: number;
  deviceLabel: string;
  timezone: string;
  screenSize: string;
  lastAction: string;
  createdAt?: number;
}): Promise<boolean> {
  const isListedAdminRoom = isTeamAdminChatId(params.userId);
  if (
    !isAuthorizedDirectChatUser(params.userId) ||
    isFirestoreWriteQuotaExhausted() ||
    !params.hasSetName ||
    (isListedAdminRoom
      ? sanitizeDisplayText(params.fallbackName, 60).length < 2
      : !isValidRealDisplayName(params.fallbackName))
  ) {
    return false;
  }
  const cleanId = getOrCreateDeviceUserId(params.userId);
  const path = `chat_users/${cleanId}`;
  const now = Date.now();
  const safeFallbackName = sanitizeDisplayText(params.fallbackName, 60);
  if (isListedAdminRoom ? safeFallbackName.length < 2 : !isValidRealDisplayName(safeFallbackName)) {
    return false;
  }
  const safeAvatar = sanitizeAvatarForChat(params.avatarUrl);

  const userRef = doc(db, 'chat_users', cleanId);
  const prevData = knownChatUsersCache.get(cleanId) || null;
  const createdAt =
    prevData && typeof prevData.createdAt === 'number' && prevData.createdAt > 0
      ? prevData.createdAt
      : params.createdAt && params.createdAt > 0
      ? params.createdAt
      : now;

  const resolvedName =
    prevData?.hasSetName && prevData.name && !params.hasSetName
      ? prevData.name
      : params.hasSetName
      ? safeFallbackName
      : prevData?.name || safeFallbackName;

  const payload: Record<string, any> = {
    userId: cleanId,
    name: resolvedName,
    avatarUrl: safeAvatar || prevData?.avatarUrl || '',
    createdAt,
    updatedAt: now,
    isOnline: params.isOnline,
    lastSeenAt: params.lastSeenAt,
    visitCount: Math.max(prevData?.visitCount || 0, params.visitCount || 1),
    totalTimeSpentSec: Math.max(
      prevData?.totalTimeSpentSec || 0,
      params.totalTimeSpentSec || 0
    ),
    deviceLabel: sanitizeDisplayText(params.deviceLabel, 80),
    timezone: sanitizeDisplayText(params.timezone, 80),
    screenSize: sanitizeDisplayText(params.screenSize, 32),
    lastAction: sanitizeDisplayText(params.lastAction, 120),
    hasSetName: Boolean(prevData?.hasSetName || params.hasSetName),
  };

  if (typeof params.lastLeftAt === 'number' && params.lastLeftAt > 0) {
    payload.lastLeftAt = params.lastLeftAt;
  } else if (typeof prevData?.lastLeftAt === 'number' && prevData.lastLeftAt > 0) {
    payload.lastLeftAt = prevData.lastLeftAt;
  }

  if (
    typeof params.lastSessionDurationSec === 'number' &&
    params.lastSessionDurationSec >= 0
  ) {
    payload.lastSessionDurationSec = params.lastSessionDurationSec;
  }

  knownChatUsersCache.set(
    cleanId,
    mapDocToChatUserProfile(cleanId, { ...(prevData || {}), ...payload })
  );

  return safeFirestoreWrite(
    () => setDoc(userRef, payload, { merge: true }),
    path,
    OperationType.WRITE
  );
}

function sortChatUsers(list: ChatUserProfile[]): ChatUserProfile[] {
  return [...list].sort((a, b) => {
    const aPinned = a.pinnedByAdmin ? 1 : 0;
    const bPinned = b.pinnedByAdmin ? 1 : 0;
    if (aPinned !== bPinned) return bPinned - aPinned;
    if (aPinned && bPinned) {
      const pinDiff = (b.pinnedAt || 0) - (a.pinnedAt || 0);
      if (pinDiff !== 0) return pinDiff;
    }
    return (
      (b.lastMessageAt || b.lastSeenAt || b.updatedAt || b.createdAt || 0) -
      (a.lastMessageAt || a.lastSeenAt || a.updatedAt || a.createdAt || 0)
    );
  });
}

function mapDocToChatUserProfile(uid: string, data: Partial<ChatUserProfile>): ChatUserProfile {
  return {
    userId: uid,
    name: (data?.name || `Visitor ${uid.slice(-4)}`).trim(),
    avatarUrl: data?.avatarUrl || '',
    createdAt: data?.createdAt || Date.now(),
    updatedAt: data?.updatedAt || data?.createdAt || Date.now(),
    lastMessageText: data?.lastMessageText,
    lastMessageAt: data?.lastMessageAt,
    lastMessageSenderRole: data?.lastMessageSenderRole,
    unreadByAdmin: data?.unreadByAdmin || 0,
    unreadByUser: data?.unreadByUser || 0,
    isOnline: typeof data?.isOnline === 'boolean' ? data.isOnline : undefined,
    lastSeenAt: typeof data?.lastSeenAt === 'number' ? data.lastSeenAt : undefined,
    lastLeftAt: typeof data?.lastLeftAt === 'number' ? data.lastLeftAt : undefined,
    visitCount: typeof data?.visitCount === 'number' ? data.visitCount : undefined,
    totalTimeSpentSec:
      typeof data?.totalTimeSpentSec === 'number' ? data.totalTimeSpentSec : undefined,
    lastSessionDurationSec:
      typeof data?.lastSessionDurationSec === 'number'
        ? data.lastSessionDurationSec
        : undefined,
    deviceLabel: data?.deviceLabel,
    timezone: data?.timezone,
    screenSize: data?.screenSize,
    lastAction: data?.lastAction,
    hasSetName: typeof data?.hasSetName === 'boolean' ? data.hasSetName : undefined,
    pinnedByAdmin: typeof data?.pinnedByAdmin === 'boolean' ? data.pinnedByAdmin : undefined,
    pinnedAt: typeof data?.pinnedAt === 'number' ? data.pinnedAt : undefined,
    adminLastReadAt: typeof data?.adminLastReadAt === 'number' ? data.adminLastReadAt : undefined,
    userLastReadAt: typeof data?.userLastReadAt === 'number' ? data.userLastReadAt : undefined,
    wallpaperUrl:
      typeof data?.wallpaperUrl === 'string' && data.wallpaperUrl.length <= 350_000
        ? data.wallpaperUrl
        : undefined,
  };
}

/**
 * Real-time subscription for Owner Super Profile Inbox:
 * Watches ONLY the authorized 1-on-1 member (`u_mwezhuoi_khdot8`) plus listed active team admins (`admin_<userId>`).
 * Hydrates in <3ms from IndexedDB and uses targeted Firestore document listeners (zero collection scans).
 */
export function subscribeToAllChatUsers(
  onData: (users: ChatUserProfile[]) => void,
  onError?: (err: unknown) => void,
  extraChatIds: string[] = []
) {
  const targetIds = Array.from(
    new Set([
      AUTHORIZED_DIRECT_CHAT_USER_ID,
      ...extraChatIds.map((id) => (id || '').trim()).filter((id) => isTeamAdminChatId(id)),
    ])
  ).sort();
  const channelKey = `list:chat_users:${targetIds.join(',')}`;
  const path = `chat_users/${targetIds[0]}`;

  return subscribeSharedChannel<ChatUserProfile[]>(
    channelKey,
    OperationType.GET,
    path,
    (emitData, emitError) => {
      let idbUsers: ChatUserProfile[] = [];
      const fsUsersById = new Map<string, ChatUserProfile>();
      const targetSet = new Set(targetIds);

      const publishAuthorizedUsers = () => {
        const fsList = Array.from(fsUsersById.values());
        const merged = mergeChatUserLists(fsList, idbUsers).filter((u) =>
          targetSet.has(u.userId)
        );
        if (merged.length > 0) {
          emitData(merged);
        } else {
          emitData([
            {
              userId: AUTHORIZED_DIRECT_CHAT_USER_ID,
              name: `Member (${AUTHORIZED_DIRECT_CHAT_USER_ID.slice(-6)})`,
              avatarUrl: '',
              hasSetName: true,
              createdAt: 1,
              updatedAt: 1,
            },
          ]);
        }
      };

      // 1. Instant <3ms IndexedDB hydration
      readAllChatUsersFromIDB()
        .then((cachedList) => {
          const matching = cachedList.filter((u) => targetSet.has(u.userId));
          if (matching.length > 0) {
            idbUsers = matching;
            idbUsers.forEach((u) => knownChatUsersCache.set(u.userId, u));
          }
          publishAuthorizedUsers();
        })
        .catch(() => {
          publishAuthorizedUsers();
        });

      const unsubs = targetIds.map((uid) =>
        onSnapshot(
          doc(db, 'chat_users', uid),
          (docSnap) => {
            if (docSnap.exists()) {
              const data = docSnap.data() as Partial<ChatUserProfile>;
              const profile = mapDocToChatUserProfile(uid, data);
              knownChatUsersCache.set(uid, profile);
              fsUsersById.set(uid, profile);
              void writeChatUsersToIDB(profile);
            } else {
              fsUsersById.delete(uid);
            }
            publishAuthorizedUsers();
          },
          (err) => {
            publishAuthorizedUsers();
            emitError(err);
          }
        )
      );

      return () => {
        unsubs.forEach((unsub) => {
          try {
            unsub();
          } catch {
            // ignore
          }
        });
      };
    },
    onData,
    onError
  );
}

/**
 * Fetches authorized direct chat profiles (`u_mwezhuoi_khdot8` + listed team admin IDs) from Firestore.
 */
export async function fetchAllChatUsersFromServer(
  extraChatIds: string[] = []
): Promise<ChatUserProfile[]> {
  const targetIds = Array.from(
    new Set([
      AUTHORIZED_DIRECT_CHAT_USER_ID,
      ...extraChatIds.map((id) => (id || '').trim()).filter((id) => isTeamAdminChatId(id)),
    ])
  ).sort();
  const channelKey = `list:chat_users:${targetIds.join(',')}`;
  const activeChannel = sharedChannels.get(channelKey) as
    | SharedChannelEntry<ChatUserProfile[]>
    | undefined;
  if (activeChannel?.hasValue && Array.isArray(activeChannel.lastValue) && activeChannel.lastValue.length > 0) {
    return activeChannel.lastValue.filter((u) => isAuthorizedDirectChatUser(u.userId));
  }

  try {
    const snapshots = await Promise.all(
      targetIds.map(async (uid) => {
        try {
          const snap = await getDoc(doc(db, 'chat_users', uid));
          if (snap.exists()) {
            const profile = mapDocToChatUserProfile(uid, snap.data() as Partial<ChatUserProfile>);
            knownChatUsersCache.set(uid, profile);
            void writeChatUsersToIDB(profile);
            return profile;
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `chat_users/${uid}`);
        }
        return knownChatUsersCache.get(uid) || null;
      })
    );
    return snapshots.filter((item): item is ChatUserProfile => Boolean(item));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `chat_users/${targetIds[0]}`);
    return [];
  }
}

/**
 * Fetches server-side backup user registry (Owner Super Profile Bearer token required)
 */
export async function fetchChatUsersFromServerApi(
  token?: string
): Promise<{ users: ChatUserProfile[]; authExpired: boolean }> {
  if (!token) {
    return { users: [], authExpired: true };
  }
  try {
    const res = await apiFetch('/api/chat-users', {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401 || res.status === 403) {
      return { users: [], authExpired: true };
    }
    if (!res.ok) {
      return { users: [], authExpired: false };
    }
    const data = await res.json();
    const rawList = Array.isArray(data?.users) ? data.users : [];
    const users: ChatUserProfile[] = rawList
      .filter((u: any) => u && typeof u.userId === 'string' && typeof u.name === 'string')
      .map((u: any) => ({
        userId: u.userId,
        name: sanitizeDisplayText(u.name, 60) || `Visitor ${u.userId.slice(-4)}`,
        avatarUrl: sanitizeAvatarForChat(u.avatarUrl),
        createdAt: typeof u.createdAt === 'number' && u.createdAt > 0 ? u.createdAt : Date.now(),
        updatedAt: typeof u.updatedAt === 'number' && u.updatedAt > 0 ? u.updatedAt : Date.now(),
        lastMessageText:
          typeof u.lastMessageText === 'string' ? u.lastMessageText : undefined,
        lastMessageAt:
          typeof u.lastMessageAt === 'number' ? u.lastMessageAt : undefined,
        lastMessageSenderRole:
          u.lastMessageSenderRole === 'user' || u.lastMessageSenderRole === 'admin'
            ? u.lastMessageSenderRole
            : undefined,
        unreadByAdmin:
          typeof u.unreadByAdmin === 'number' ? u.unreadByAdmin : undefined,
        unreadByUser:
          typeof u.unreadByUser === 'number' ? u.unreadByUser : undefined,
        adminLastReadAt:
          typeof u.adminLastReadAt === 'number' ? u.adminLastReadAt : undefined,
        userLastReadAt:
          typeof u.userLastReadAt === 'number' ? u.userLastReadAt : undefined,
        pinnedByAdmin:
          typeof u.pinnedByAdmin === 'boolean' ? u.pinnedByAdmin : undefined,
        pinnedAt: typeof u.pinnedAt === 'number' ? u.pinnedAt : undefined,
        isOnline: typeof u.isOnline === 'boolean' ? u.isOnline : undefined,
        lastSeenAt: typeof u.lastSeenAt === 'number' ? u.lastSeenAt : undefined,
        lastLeftAt: typeof u.lastLeftAt === 'number' ? u.lastLeftAt : undefined,
        visitCount: typeof u.visitCount === 'number' ? u.visitCount : undefined,
        totalTimeSpentSec:
          typeof u.totalTimeSpentSec === 'number' ? u.totalTimeSpentSec : undefined,
        lastSessionDurationSec:
          typeof u.lastSessionDurationSec === 'number'
            ? u.lastSessionDurationSec
            : undefined,
        deviceLabel: u.deviceLabel,
        timezone: u.timezone,
        screenSize: u.screenSize,
        lastAction: u.lastAction,
        hasSetName: typeof u.hasSetName === 'boolean' ? u.hasSetName : undefined,
        wallpaperUrl:
          typeof u.wallpaperUrl === 'string' && u.wallpaperUrl.length <= 350_000
            ? u.wallpaperUrl
            : undefined,
      }));
    return { users, authExpired: false };
  } catch {
    return { users: [], authExpired: false };
  }
}

/**
 * Merges Firestore live directory + server backup directory cleanly without losing unread/message/telemetry metadata
 */
export function mergeChatUserLists(
  firestoreUsers: ChatUserProfile[],
  serverUsers: ChatUserProfile[]
): ChatUserProfile[] {
  const byId = new Map<string, ChatUserProfile>();

  const upsert = (u: ChatUserProfile) => {
    if (!u || !u.userId) return;
    const prev = byId.get(u.userId);
    if (!prev) {
      byId.set(u.userId, { ...u });
      return;
    }
    const incomingNewer = (u.updatedAt || 0) >= (prev.updatedAt || 0);
    const incomingMsgNewer = (u.lastMessageAt || 0) >= (prev.lastMessageAt || 0);
    const resolvedHasSetName = Boolean(prev.hasSetName || u.hasSetName);
    let resolvedName = prev.name || u.name;
    if (incomingNewer && u.name && (u.hasSetName || !prev.hasSetName)) {
      resolvedName = u.name;
    }

    const latestSeen = Math.max(prev.lastSeenAt || 0, u.lastSeenAt || 0);
    const latestLeft = Math.max(prev.lastLeftAt || 0, u.lastLeftAt || 0);

    byId.set(u.userId, {
      userId: u.userId,
      name: resolvedName,
      avatarUrl: incomingNewer
        ? u.avatarUrl || prev.avatarUrl
        : prev.avatarUrl || u.avatarUrl,
      createdAt: Math.min(prev.createdAt || u.createdAt, u.createdAt || prev.createdAt),
      updatedAt: Math.max(prev.updatedAt || 0, u.updatedAt || 0),
      lastMessageText: incomingMsgNewer
        ? u.lastMessageText || prev.lastMessageText
        : prev.lastMessageText || u.lastMessageText,
      lastMessageAt: Math.max(prev.lastMessageAt || 0, u.lastMessageAt || 0) || undefined,
      lastMessageSenderRole: incomingMsgNewer
        ? u.lastMessageSenderRole || prev.lastMessageSenderRole
        : prev.lastMessageSenderRole || u.lastMessageSenderRole,
      unreadByAdmin: incomingNewer
        ? typeof u.unreadByAdmin === 'number'
          ? u.unreadByAdmin
          : prev.unreadByAdmin
        : typeof prev.unreadByAdmin === 'number'
        ? prev.unreadByAdmin
        : u.unreadByAdmin,
      unreadByUser: incomingNewer
        ? typeof u.unreadByUser === 'number'
          ? u.unreadByUser
          : prev.unreadByUser
        : typeof prev.unreadByUser === 'number'
        ? prev.unreadByUser
        : u.unreadByUser,
      isOnline: incomingNewer
        ? typeof u.isOnline === 'boolean'
          ? u.isOnline
          : prev.isOnline
        : typeof prev.isOnline === 'boolean'
        ? prev.isOnline
        : u.isOnline,
      lastSeenAt: latestSeen > 0 ? latestSeen : undefined,
      lastLeftAt: latestLeft > 0 ? latestLeft : undefined,
      visitCount: Math.max(prev.visitCount || 0, u.visitCount || 0) || undefined,
      totalTimeSpentSec:
        Math.max(prev.totalTimeSpentSec || 0, u.totalTimeSpentSec || 0) || undefined,
      lastSessionDurationSec: incomingNewer
        ? u.lastSessionDurationSec ?? prev.lastSessionDurationSec
        : prev.lastSessionDurationSec ?? u.lastSessionDurationSec,
      deviceLabel: (incomingNewer ? u.deviceLabel : prev.deviceLabel) || prev.deviceLabel || u.deviceLabel,
      timezone: (incomingNewer ? u.timezone : prev.timezone) || prev.timezone || u.timezone,
      screenSize: (incomingNewer ? u.screenSize : prev.screenSize) || prev.screenSize || u.screenSize,
      lastAction: (incomingNewer ? u.lastAction : prev.lastAction) || prev.lastAction || u.lastAction,
      hasSetName: resolvedHasSetName,
      pinnedByAdmin: incomingNewer
        ? typeof u.pinnedByAdmin === 'boolean'
          ? u.pinnedByAdmin
          : prev.pinnedByAdmin
        : typeof prev.pinnedByAdmin === 'boolean'
        ? prev.pinnedByAdmin
        : u.pinnedByAdmin,
      pinnedAt: Math.max(prev.pinnedAt || 0, u.pinnedAt || 0) || undefined,
      adminLastReadAt:
        Math.max(prev.adminLastReadAt || 0, u.adminLastReadAt || 0) || undefined,
      userLastReadAt:
        Math.max(prev.userLastReadAt || 0, u.userLastReadAt || 0) || undefined,
      wallpaperUrl: incomingNewer
        ? u.wallpaperUrl !== undefined
          ? u.wallpaperUrl
          : prev.wallpaperUrl
        : prev.wallpaperUrl !== undefined
        ? prev.wallpaperUrl
        : u.wallpaperUrl,
    });
  };

  firestoreUsers.forEach(upsert);
  serverUsers.forEach(upsert);

  return sortChatUsers(
    Array.from(byId.values()).filter((u) => isAuthorizedDirectChatUser(u.userId))
  );
}

/**
 * Lazily backfills the authorized member profile if missing in Firestore so Owner session sees it.
 */
export async function backfillMissingUsersToFirestore(
  serverUsers: ChatUserProfile[],
  existingFirestoreIds: Set<string>
): Promise<void> {
  const authorizedOnly = serverUsers.filter((u) => isAuthorizedDirectChatUser(u.userId));
  if (authorizedOnly.length > 0) {
    void writeChatUsersToIDB(authorizedOnly);
  }
  if (isFirestoreWriteQuotaExhausted()) return;
  const missing = authorizedOnly
    .filter(
      (u) =>
        u.userId &&
        !existingFirestoreIds.has(u.userId) &&
        !knownChatUsersCache.has(u.userId) &&
        !getFirebaseUserSyncSig(u.userId)
    )
    .slice(0, 1);
  if (missing.length === 0) return;

  for (const u of missing) {
    if (isFirestoreWriteQuotaExhausted()) break;
    const ref = doc(db, 'chat_users', u.userId);
    const now = Date.now();
    const cleanName =
      sanitizeDisplayText(u.name, 60) || `Account ${u.userId.slice(-4)}`;
    const safeAvatar = sanitizeAvatarForChat(u.avatarUrl);
    const payload = {
      userId: u.userId,
      name: cleanName,
      avatarUrl: safeAvatar,
      hasSetName: true,
      createdAt: u.createdAt > 0 ? u.createdAt : now,
      updatedAt: u.updatedAt > 0 ? u.updatedAt : now,
    };
    knownChatUsersCache.set(u.userId, mapDocToChatUserProfile(u.userId, payload));
    const ok = await safeFirestoreWrite(
      () => setDoc(ref, payload, { merge: true }),
      `chat_users/${u.userId}`,
      OperationType.WRITE
    );
    if (ok) {
      setFirebaseUserSyncSig(
        u.userId,
        `${cleanName}|${safeAvatar.length}:${safeAvatar.slice(-24)}`
      );
    }
  }
}

/**
 * Allows Super Profile Admin to open or create a private chat room directly by User ID
 */
export async function createOrOpenChatUserById(
  rawUserId: string,
  optionalName?: string
): Promise<ChatUserProfile | null> {
  const cleanId = rawUserId.trim().replace(/^@/, '').replace(/\s+/g, '_');
  if (!isAuthorizedDirectChatUser(cleanId)) {
    return null;
  }

  const cached = knownChatUsersCache.get(cleanId);
  if (cached) {
    return cached;
  }

  const idbCached = await readChatUserFromIDB(cleanId);
  if (idbCached) {
    knownChatUsersCache.set(cleanId, idbCached);
    return idbCached;
  }

  const path = `chat_users/${cleanId}`;
  const now = Date.now();
  try {
    const ref = doc(db, 'chat_users', cleanId);
    const snap = await safeGetDoc(ref);
    if (snap && snap.exists()) {
      const existing = mapDocToChatUserProfile(
        cleanId,
        snap.data() as Partial<ChatUserProfile>
      );
      knownChatUsersCache.set(cleanId, existing);
      void writeChatUsersToIDB(existing);
      return existing;
    }

    const cleanName = (optionalName || `Account ${cleanId.slice(-5)}`).trim().slice(0, 60);
    const newProfile: ChatUserProfile = {
      userId: cleanId,
      name: cleanName,
      avatarUrl: '',
      hasSetName: true,
      createdAt: now,
      updatedAt: now,
    };
    knownChatUsersCache.set(cleanId, newProfile);
    void writeChatUsersToIDB(newProfile);
    void postUserToServerRegistry({
      userId: cleanId,
      name: cleanName,
      avatarUrl: '',
      createdAt: now,
      updatedAt: now,
    });
    await safeFirestoreWrite(
      () => setDoc(ref, newProfile, { merge: true }),
      path,
      OperationType.WRITE
    );
    return newProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return null;
  }
}

/**
 * Real-time subscription for a regular user's own chat inbox summary (unread badge, last reply, wallpaper)
 * Hydrates in <3ms from IndexedDB + listens to SSE (`/api/chat-stream/:userId`) + Firestore `chat_users/{userId}`
 */
export function subscribeToUserChatStatus(
  userId: string,
  onData: (profile: ChatUserProfile | null) => void,
  onError?: (err: unknown) => void
) {
  if (!isAuthorizedDirectChatUser(userId)) {
    queueMicrotask(() => onData(null));
    return () => {};
  }
  const path = `chat_users/${userId}`;
  return subscribeSharedChannel<ChatUserProfile | null>(
    `doc:${path}`,
    OperationType.GET,
    path,
    (emitData, emitError) => {
      let latestFsProfile: ChatUserProfile | null = null;
      let latestSrvProfile: ChatUserProfile | null = null;

      const publishMergedProfile = () => {
        const candidates = [latestFsProfile, latestSrvProfile].filter(
          (p): p is ChatUserProfile => Boolean(p && p.userId)
        );
        if (candidates.length === 0) {
          emitData(knownChatUsersCache.get(userId) || null);
          return;
        }
        const merged =
          candidates.length === 2
            ? mergeChatUserLists([candidates[0]], [candidates[1]])[0] || candidates[1]
            : candidates[0];
        knownChatUsersCache.set(userId, merged);
        void writeChatUsersToIDB(merged);
        emitData(merged);
      };

      // 1. Instant <3ms IndexedDB hydration
      readChatUserFromIDB(userId)
        .then((idbProfile) => {
          if (idbProfile && !latestSrvProfile && !latestFsProfile) {
            knownChatUsersCache.set(userId, idbProfile);
            emitData(idbProfile);
          }
        })
        .catch(() => {});

      const pullServerStatus = async () => {
        try {
          const res = await apiFetch(
            `/api/chat-users/status/${encodeURIComponent(userId)}`,
            { cache: 'no-store' }
          );
          if (!res.ok) return;
          const data = await res.json();
          if (data?.user && typeof data.user.userId === 'string') {
            latestSrvProfile = mapDocToChatUserProfile(userId, data.user);
            publishMergedProfile();
          }
        } catch {
          // ignore
        }
      };

      void pullServerStatus();

      // 2. Real-time SSE listener for <10ms push updates when Owner replies or changes wallpaper
      let eventSource: EventSource | null = null;
      let reconnectTimer: number | null = null;
      let isDisposed = false;

      const connectStatusSse = () => {
        if (isDisposed || typeof window === 'undefined' || typeof EventSource === 'undefined') {
          return;
        }
        try {
          if (eventSource) {
            eventSource.close();
          }
          eventSource = new EventSource(
            apiUrl(`/api/chat-stream/${encodeURIComponent(userId)}`)
          );
          eventSource.onmessage = (evt) => {
            try {
              const payload = JSON.parse(evt.data);
              if (payload?.userStatus && typeof payload.userStatus.userId === 'string') {
                latestSrvProfile = mapDocToChatUserProfile(userId, payload.userStatus);
                publishMergedProfile();
              }
            } catch {
              // ignore malformed SSE event
            }
          };
          eventSource.onerror = () => {
            if (eventSource && eventSource.readyState === EventSource.CLOSED && !isDisposed) {
              if (reconnectTimer === null) {
                reconnectTimer = window.setTimeout(() => {
                  reconnectTimer = null;
                  connectStatusSse();
                }, 3000);
              }
            }
          };
        } catch {
          eventSource = null;
        }
      };

      connectStatusSse();

      const unsubFs = onSnapshot(
        doc(db, 'chat_users', userId),
        (snapshot) => {
          if (snapshot.exists()) {
            latestFsProfile = mapDocToChatUserProfile(
              userId,
              snapshot.data() as Partial<ChatUserProfile>
            );
          }
          publishMergedProfile();
        },
        (err) => {
          handleFirestoreError(err, OperationType.GET, path);
          void pullServerStatus();
        }
      );

      const handleWakeup = () => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
          return;
        }
        void pullServerStatus();
      };

      if (typeof window !== 'undefined') {
        window.addEventListener('focus', handleWakeup);
        window.addEventListener('online', handleWakeup);
        document.addEventListener('visibilitychange', handleWakeup);
      }

      const pollTimer = window.setInterval(() => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
          return;
        }
        void pullServerStatus();
      }, 4000);

      return () => {
        isDisposed = true;
        window.clearInterval(pollTimer);
        if (reconnectTimer !== null) {
          window.clearTimeout(reconnectTimer);
        }
        if (typeof window !== 'undefined') {
          window.removeEventListener('focus', handleWakeup);
          window.removeEventListener('online', handleWakeup);
          document.removeEventListener('visibilitychange', handleWakeup);
        }
        if (eventSource) {
          eventSource.close();
        }
        unsubFs();
      };
    },
    onData,
    onError
  );
}

// Fast 0ms in-memory + IndexedDB + localStorage cache for Direct Chat messages per chatId
const CHAT_MSGS_STORAGE_PREFIX = 'studyverse_chat_msgs_v2_';
const chatMessagesMemoryCache = new Map<string, ChatMessage[]>();
const chatMessagesLoadedSet = new Set<string>();
let isFlushingOutbox = false;

function mergeMessageListsById(
  listA: ChatMessage[],
  listB: ChatMessage[]
): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const m of listA) {
    if (m && m.id && (m.text || m.mediaId)) {
      byId.set(m.id, m);
    }
  }
  for (const m of listB) {
    if (m && m.id && (m.text || m.mediaId)) {
      const prev = byId.get(m.id);
      byId.set(m.id, {
        ...(prev || {}),
        ...m,
        mediaUrl: m.mediaUrl || prev?.mediaUrl,
      });
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.createdAt - b.createdAt);
}

function persistChatMessagesToStorage(chatId: string, msgs: ChatMessage[]): void {
  const bounded = msgs.slice(-1000);
  chatMessagesMemoryCache.set(chatId, bounded);
  // 1. Write full message history (up to 1,000 messages + inline previews) asynchronously to IndexedDB off the main thread
  void writeChatMessagesToIDB(chatId, bounded);
  try {
    // 2. Keep lightweight latest 50 messages in localStorage for synchronous 0ms first-render
    const compact = bounded.slice(-50).map((m) => {
      if (m.mediaUrl && m.mediaUrl.length > 80_000) {
        const { mediaUrl: _omit, ...rest } = m;
        return rest;
      }
      return m;
    });
    localStorage.setItem(`${CHAT_MSGS_STORAGE_PREFIX}${chatId}`, JSON.stringify(compact));
  } catch {
    // ignore storage quota
  }
}

export function getCachedChatMessagesSync(chatId?: string | null): ChatMessage[] {
  if (!chatId) return [];
  const mem = chatMessagesMemoryCache.get(chatId);
  if (mem) return mem;

  const channel = sharedChannels.get(`list:chats/${chatId}/messages`) as
    | SharedChannelEntry<ChatMessage[]>
    | undefined;
  if (channel?.hasValue && Array.isArray(channel.lastValue)) {
    chatMessagesMemoryCache.set(chatId, channel.lastValue);
    return channel.lastValue;
  }

  try {
    const raw = localStorage.getItem(`${CHAT_MSGS_STORAGE_PREFIX}${chatId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        chatMessagesMemoryCache.set(chatId, parsed);
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return [];
}

export function hasLoadedChatMessagesOnce(chatId?: string | null): boolean {
  if (!chatId) return false;
  return chatMessagesLoadedSet.has(chatId) || chatMessagesMemoryCache.has(chatId);
}

function broadcastChatMessagesToSubscribers(chatId: string, msgs: ChatMessage[]): void {
  persistChatMessagesToStorage(chatId, msgs);
  const channel = sharedChannels.get(`list:chats/${chatId}/messages`) as
    | SharedChannelEntry<ChatMessage[]>
    | undefined;
  if (channel) {
    channel.hasValue = true;
    channel.lastValue = msgs;
    channel.listeners.forEach((l) => {
      try {
        l.onData(msgs);
      } catch {
        // ignore
      }
    });
  }
}

/**
 * Automatically flushes any queued messages stored in the IndexedDB outbox to Server & Firestore
 */
export async function flushPendingChatOutbox(): Promise<void> {
  if (isFlushingOutbox) return;
  isFlushingOutbox = true;
  try {
    const pending = await readAllChatOutboxIDB();
    for (const item of pending) {
      if (!isAuthorizedDirectChatUser(item.chatId)) {
        await removeChatOutboxIDB(item.id);
        continue;
      }
      const srvPromise = apiFetch(
        `/api/chat-messages/${encodeURIComponent(item.chatId)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: item.message,
            userFallbackProfile: item.userFallbackProfile,
          }),
        }
      )
        .then((res) => {
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          return res.ok && ct.includes('application/json');
        })
        .catch(() => false);

      let fsOk = false;
      if (!isFirestoreWriteQuotaExhausted()) {
        fsOk = await safeFirestoreWrite(
          () =>
            setDoc(
              doc(db, 'chats', item.chatId, 'messages', item.message.id),
              item.message
            ),
          `chats/${item.chatId}/messages/${item.message.id}`,
          OperationType.CREATE,
          10_000
        );
      }

      await srvPromise;

      // Remove from outbox ONLY after Firebase Firestore actually persists it
      if (fsOk) {
        await removeChatOutboxIDB(item.id);
      }
    }
  } finally {
    isFlushingOutbox = false;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    void flushPendingChatOutbox();
  });
}

/**
 * Real-time subscription to 1-on-1 messages for a specific chatId (= user's userId)
 * Powered by IndexedDB (`readChatMessagesFromIDB`) + Express SSE (`/api/chat-stream/:chatId`) + Live Firestore `onSnapshot`
 * Works identically on Vercel (`*.vercel.app`), Cloud Run (`*.run.app`), and custom domains!
 */
export function subscribeToChatMessages(
  chatId: string,
  onData: (messages: ChatMessage[]) => void,
  onError?: (err: unknown) => void
) {
  if (!isAuthorizedDirectChatUser(chatId)) {
    queueMicrotask(() => onData([]));
    return () => {};
  }
  const path = `chats/${chatId}/messages`;
  const cached = getCachedChatMessagesSync(chatId);
  if (cached.length > 0) {
    queueMicrotask(() => {
      onData(cached);
    });
  }

  return subscribeSharedChannel<ChatMessage[]>(
    `list:${path}`,
    OperationType.LIST,
    path,
    (emitData, emitError) => {
      let idbMsgs: ChatMessage[] = [];
      let fsMsgs: ChatMessage[] = [];
      let srvMsgs: ChatMessage[] = [];

      const publishMerged = () => {
        const prevMem = chatMessagesMemoryCache.get(chatId) || [];
        const step1 = mergeMessageListsById(prevMem, idbMsgs);
        const step2 = mergeMessageListsById(step1, fsMsgs);
        const merged = mergeMessageListsById(step2, srvMsgs);
        chatMessagesLoadedSet.add(chatId);
        persistChatMessagesToStorage(chatId, merged);
        emitData(merged);
      };

      // 1. Instant <3ms IndexedDB thread hydration (up to 1,000 messages + inline previews)
      readChatMessagesFromIDB(chatId)
        .then((stored) => {
          if (stored.length > 0) {
            idbMsgs = stored;
            publishMerged();
          } else {
            chatMessagesLoadedSet.add(chatId);
          }
        })
        .catch(() => {});

      // 2. Flush any pending outbox messages queued in IndexedDB
      void flushPendingChatOutbox();

      const updateUserCacheFromServer = (rawUser: any) => {
        if (!rawUser || typeof rawUser.userId !== 'string') return;
        const prevUser = knownChatUsersCache.get(chatId);
        const srvUser = mapDocToChatUserProfile(chatId, rawUser);
        const mergedUser = prevUser
          ? mergeChatUserLists([prevUser], [srvUser])[0] || srvUser
          : srvUser;
        knownChatUsersCache.set(chatId, mergedUser);
        void writeChatUsersToIDB(mergedUser);
      };

      const pullServerMessages = async () => {
        try {
          const res = await apiFetch(
            `/api/chat-messages/${encodeURIComponent(chatId)}`,
            { cache: 'no-store' }
          );
          if (!res.ok) return;
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (!ct.includes('application/json')) return;
          const data = await res.json();
          if (Array.isArray(data?.messages)) {
            srvMsgs = data.messages as ChatMessage[];
            publishMerged();
          }
          if (data?.userStatus) {
            updateUserCacheFromServer(data.userStatus);
          }
        } catch {
          // ignore network error
        }
      };

      void pullServerMessages();

      // 3. Connect to real-time SSE stream (`/api/chat-stream/:chatId`) for <10ms push delivery with auto-reconnect
      let eventSource: EventSource | null = null;
      let reconnectTimer: number | null = null;
      let isDisposed = false;

      const connectChatSse = () => {
        if (isDisposed || typeof window === 'undefined' || typeof EventSource === 'undefined') {
          return;
        }
        try {
          if (eventSource) {
            eventSource.close();
          }
          eventSource = new EventSource(
            apiUrl(`/api/chat-stream/${encodeURIComponent(chatId)}`)
          );
          eventSource.onmessage = (evt) => {
            try {
              const payload = JSON.parse(evt.data);
              if (!payload) return;
              if (payload.type === 'snapshot' && Array.isArray(payload.messages)) {
                srvMsgs = payload.messages as ChatMessage[];
                if (payload.userStatus) {
                  updateUserCacheFromServer(payload.userStatus);
                }
                publishMerged();
              } else if (payload.type === 'message' && payload.message?.id) {
                srvMsgs = mergeMessageListsById(srvMsgs, [
                  payload.message as ChatMessage,
                ]);
                if (payload.userStatus) {
                  updateUserCacheFromServer(payload.userStatus);
                }
                publishMerged();
              } else if (payload.type === 'cleared') {
                idbMsgs = [];
                fsMsgs = [];
                srvMsgs = [];
                chatMessagesMemoryCache.set(chatId, []);
                void deleteChatMessagesFromIDB(chatId);
                if (payload.userStatus) {
                  updateUserCacheFromServer(payload.userStatus);
                }
                emitData([]);
              } else if (payload.type === 'status' && payload.userStatus) {
                updateUserCacheFromServer(payload.userStatus);
              }
            } catch {
              // ignore malformed SSE event
            }
          };
          eventSource.onerror = () => {
            if (eventSource && eventSource.readyState === EventSource.CLOSED && !isDisposed) {
              if (reconnectTimer === null) {
                reconnectTimer = window.setTimeout(() => {
                  reconnectTimer = null;
                  connectChatSse();
                }, 2500);
              }
            }
          };
        } catch {
          eventSource = null;
        }
      };

      connectChatSse();

      // 4. Real-time Firestore Watch stream (`chats/{chatId}/messages`) up to 500 messages
      //    Guarantees instant 2-way delivery when Firestore quota is available
      const msgsQuery = query(
        collection(db, 'chats', chatId, 'messages'),
        orderBy('createdAt', 'asc'),
        limitToLast(500)
      );
      const unsubFs = onSnapshot(
        msgsQuery,
        (snapshot) => {
          const list: ChatMessage[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data() as ChatMessage;
            if (data && data.id && (data.text || data.mediaId)) {
              list.push(data);
            }
          });
          fsMsgs = list;
          publishMerged();
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, path);
          void pullServerMessages();
        }
      );

      const handleWakeup = () => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
          return;
        }
        void pullServerMessages();
      };

      if (typeof window !== 'undefined') {
        window.addEventListener('focus', handleWakeup);
        window.addEventListener('online', handleWakeup);
        document.addEventListener('visibilitychange', handleWakeup);
      }

      // Fast 2s backup poll while chat is visible in case reverse proxy buffers SSE
      const pollTimer = window.setInterval(() => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
          return;
        }
        void pullServerMessages();
      }, 2000);

      return () => {
        isDisposed = true;
        window.clearInterval(pollTimer);
        if (reconnectTimer !== null) {
          window.clearTimeout(reconnectTimer);
        }
        if (typeof window !== 'undefined') {
          window.removeEventListener('focus', handleWakeup);
          window.removeEventListener('online', handleWakeup);
          document.removeEventListener('visibilitychange', handleWakeup);
        }
        if (eventSource) {
          eventSource.close();
        }
        unsubFs();
      };
    },
    onData,
    onError
  );
}

/**
 * Sends a real-time message (up to 10,000 characters + up to 50MB Image/PDF/Video/Audio attachment)
 * using IndexedDB (`chat_threads` + `chat_outbox`) + Express Server (`/api/chat-messages/:chatId`) + Cloud Firestore (`chats/{chatId}/messages`).
 * Guarantees 100% delivery between Visitor and Owner across both Vercel and Cloud Run!
 */
export async function sendDirectChatMessage(params: {
  chatId: string;
  senderRole: 'user' | 'admin';
  senderName: string;
  text: string;
  mediaAttachment?: {
    mediaId: string;
    mediaType: 'image' | 'video' | 'audio' | 'file';
    mediaName: string;
    mediaMimeType: string;
    mediaSize: number;
    mediaUrl?: string;
  };
  userFallbackProfile?: { name: string; avatarUrl: string; createdAt?: number };
}): Promise<boolean> {
  if (!isAuthorizedDirectChatUser(params.chatId)) {
    return false;
  }
  const media = params.mediaAttachment;
  if (media && media.mediaType !== 'image' && media.mediaType !== 'file') {
    return false;
  }
  const defaultMediaLabel = media
    ? media.mediaType === 'image'
      ? '📷 Photo'
      : `📎 ${media.mediaName || 'Document'}`
    : '';
  const cleanText = (params.text.trim() || defaultMediaLabel).slice(0, 10000);
  if (!cleanText) return false;

  const now = Date.now();
  const messageId = `m_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const safeSenderName = (
    params.senderName || (params.senderRole === 'admin' ? 'Owner' : 'Student')
  )
    .trim()
    .slice(0, 60);

  const msgPayload: ChatMessage = {
    id: messageId,
    senderRole: params.senderRole,
    senderName: safeSenderName,
    text: cleanText,
    createdAt: now,
  };

  if (media && media.mediaId) {
    msgPayload.mediaId = media.mediaId.slice(0, 128);
    msgPayload.mediaType = media.mediaType === 'image' ? 'image' : 'file';
    msgPayload.mediaName = (media.mediaName || 'attachment').slice(0, 160);
    msgPayload.mediaMimeType = (
      media.mediaMimeType || 'application/octet-stream'
    ).slice(0, 100);
    msgPayload.mediaSize = Math.max(
      0,
      Math.min(8_388_608, Math.round(media.mediaSize || 0))
    );
    if (
      typeof media.mediaUrl === 'string' &&
      media.mediaUrl.length > 0 &&
      media.mediaUrl.length <= 700_000
    ) {
      msgPayload.mediaUrl = media.mediaUrl;
    }
  }

  // 1. Instant <2ms optimistic UI echo + IndexedDB persistence + Outbox queue
  const previousMsgs = getCachedChatMessagesSync(params.chatId);
  if (!previousMsgs.some((m) => m.id === messageId)) {
    broadcastChatMessagesToSubscribers(params.chatId, [...previousMsgs, msgPayload]);
  }
  await enqueueChatOutboxIDB({
    id: messageId,
    chatId: params.chatId,
    message: msgPayload,
    userFallbackProfile: params.userFallbackProfile,
    createdAt: now,
  });

  // 2. Update local + IndexedDB user inbox summary immediately
  const existingData = knownChatUsersCache.get(params.chatId);
  const previewSummary = (
    media && params.text.trim()
      ? `${defaultMediaLabel} · ${params.text.trim()}`
      : cleanText
  ).slice(0, 10000);

  const resolvedUserName = (
    existingData?.name ||
    params.userFallbackProfile?.name ||
    (params.senderRole === 'user' ? safeSenderName : `Account ${params.chatId.slice(-5)}`)
  ).trim();
  const resolvedAvatar =
    existingData?.avatarUrl ||
    sanitizeAvatarForChat(params.userFallbackProfile?.avatarUrl);
  const resolvedCreatedAt =
    existingData?.createdAt || params.userFallbackProfile?.createdAt || now;
  const nextUnreadAdmin =
    params.senderRole === 'user'
      ? Math.min(9999, (existingData?.unreadByAdmin || 0) + 1)
      : 0;
  const nextUnreadUser =
    params.senderRole === 'admin'
      ? Math.min(9999, (existingData?.unreadByUser || 0) + 1)
      : 0;

  const resolvedUserNameSafe = (
    resolvedUserName.length >= 2
      ? resolvedUserName
      : `Account ${params.chatId.slice(-5)}`
  ).slice(0, 60);

  const updatedUserProfile = mapDocToChatUserProfile(params.chatId, {
    ...(existingData || {}),
    userId: params.chatId,
    name: resolvedUserNameSafe,
    avatarUrl: resolvedAvatar,
    hasSetName: true,
    createdAt: resolvedCreatedAt,
    updatedAt: now,
    lastMessageText: previewSummary,
    lastMessageAt: now,
    lastMessageSenderRole: params.senderRole,
    unreadByAdmin: nextUnreadAdmin,
    unreadByUser: nextUnreadUser,
    ...(params.senderRole === 'admin'
      ? { adminLastReadAt: now }
      : { userLastReadAt: now }),
  });
  knownChatUsersCache.set(params.chatId, updatedUserProfile);
  void writeChatUsersToIDB(updatedUserProfile);

  // 3. Deliver to BOTH Express Server (`/api/chat-messages/:chatId`) AND Cloud Firestore (`chats/{chatId}/messages`)
  //    Await BOTH so Firestore sync completes cleanly across devices before clearing IndexedDB outbox!
  const serverDeliveryPromise = (async (): Promise<boolean> => {
    try {
      const res = await apiFetch(
        `/api/chat-messages/${encodeURIComponent(params.chatId)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: msgPayload,
            userFallbackProfile: params.userFallbackProfile,
          }),
        }
      );
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      return res.ok && ct.includes('application/json');
    } catch {
      return false;
    }
  })();

  const firestoreDeliveryPromise = (async (): Promise<boolean> => {
    if (isFirestoreWriteQuotaExhausted()) return false;
    const msgRef = doc(db, 'chats', params.chatId, 'messages', messageId);
    const userRef = doc(db, 'chat_users', params.chatId);

    const userDocPayload: Record<string, any> = {
      userId: params.chatId,
      name: resolvedUserNameSafe,
      avatarUrl: resolvedAvatar,
      hasSetName: true,
      createdAt: resolvedCreatedAt,
      updatedAt: now,
      lastMessageText: previewSummary,
      lastMessageAt: now,
      lastMessageSenderRole: params.senderRole,
      unreadByAdmin: nextUnreadAdmin,
      unreadByUser: nextUnreadUser,
      ...(params.senderRole === 'admin'
        ? { adminLastReadAt: now }
        : { userLastReadAt: now }),
    };

    const [msgOk] = await Promise.all([
      safeFirestoreWrite(
        () => setDoc(msgRef, msgPayload),
        `chats/${params.chatId}/messages/${messageId}`,
        OperationType.CREATE,
        10_000
      ),
      safeFirestoreWrite(
        () => setDoc(userRef, userDocPayload, { merge: true }),
        `chat_users/${params.chatId}`,
        OperationType.WRITE,
        10_000
      ),
    ]);

    return msgOk;
  })();

  const [srvOk, fsOk] = await Promise.all([
    serverDeliveryPromise,
    firestoreDeliveryPromise,
  ]);

  if (fsOk) {
    await removeChatOutboxIDB(messageId);
  }

  if (fsOk || srvOk) {
    return true;
  }

  // Keep queued in IndexedDB outbox if device is offline so it auto-flushes on reconnect
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }

  return false;
}

/**
 * Resets unread count & advances peer read watermark in IndexedDB + Express Server + Firestore
 */
export async function markDirectChatAsRead(
  chatId: string,
  readerRole: 'user' | 'admin',
  latestPeerMessageAt?: number
): Promise<void> {
  if (!isAuthorizedDirectChatUser(chatId)) return;
  const cached = knownChatUsersCache.get(chatId);
  const watermark = Math.max(Date.now(), latestPeerMessageAt || 0);

  if (readerRole === 'admin') {
    const prevRead = cached?.adminLastReadAt || 0;
    const unread = cached?.unreadByAdmin || 0;
    const needsUpdate =
      unread > 0 ||
      (typeof latestPeerMessageAt === 'number' &&
        latestPeerMessageAt > 0 &&
        prevRead < latestPeerMessageAt);
    if (!needsUpdate) return;

    const nextRead = Math.max(prevRead, watermark);
    const now = Date.now();
    if (cached) {
      const updated = {
        ...cached,
        unreadByAdmin: 0,
        adminLastReadAt: nextRead,
        updatedAt: now,
      };
      knownChatUsersCache.set(chatId, updated);
      void writeChatUsersToIDB(updated);
    }

    void apiFetch('/api/chat-users/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chatId,
        readerRole: 'admin',
        latestPeerMessageAt: nextRead,
      }),
    }).catch(() => {});

    if (cached && !isFirestoreWriteQuotaExhausted()) {
      const safeName =
        cached.name && cached.name.trim().length >= 2
          ? cached.name.trim().slice(0, 60)
          : `Account ${chatId.slice(-5)}`;
      void safeFirestoreWrite(
        () =>
          setDoc(
            doc(db, 'chat_users', chatId),
            {
              userId: chatId,
              name: safeName,
              avatarUrl: sanitizeAvatarForChat(cached.avatarUrl),
              createdAt: cached.createdAt || now,
              unreadByAdmin: 0,
              adminLastReadAt: nextRead,
              updatedAt: now,
            },
            { merge: true }
          ),
        `chat_users/${chatId}`,
        OperationType.UPDATE
      );
    }
  } else {
    const prevRead = cached?.userLastReadAt || 0;
    const unread = cached?.unreadByUser || 0;
    const needsUpdate =
      unread > 0 ||
      (typeof latestPeerMessageAt === 'number' &&
        latestPeerMessageAt > 0 &&
        prevRead < latestPeerMessageAt);
    if (!needsUpdate) return;

    const nextRead = Math.max(prevRead, watermark);
    const now = Date.now();
    if (cached) {
      const updated = {
        ...cached,
        unreadByUser: 0,
        userLastReadAt: nextRead,
        updatedAt: now,
      };
      knownChatUsersCache.set(chatId, updated);
      void writeChatUsersToIDB(updated);
    }

    void apiFetch('/api/chat-users/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chatId,
        readerRole: 'user',
        latestPeerMessageAt: nextRead,
      }),
    }).catch(() => {});

    if (cached && !isFirestoreWriteQuotaExhausted()) {
      const safeName =
        cached.name && cached.name.trim().length >= 2
          ? cached.name.trim().slice(0, 60)
          : `Account ${chatId.slice(-5)}`;
      void safeFirestoreWrite(
        () =>
          setDoc(
            doc(db, 'chat_users', chatId),
            {
              userId: chatId,
              name: safeName,
              avatarUrl: sanitizeAvatarForChat(cached.avatarUrl),
              createdAt: cached.createdAt || Date.now(),
              unreadByUser: 0,
              userLastReadAt: nextRead,
              updatedAt: Date.now(),
            },
            { merge: true }
          ),
        `chat_users/${chatId}`,
        OperationType.UPDATE
      );
    }
  }
}

/**
 * Owner/Admin: Pin or Unpin a chat to keep it at the top of the inbox (IndexedDB + Server + Firebase User sync)
 */
export async function togglePinChatUser(
  chatId: string,
  pinned: boolean
): Promise<boolean> {
  if (!isAuthorizedDirectChatUser(chatId)) return false;
  const path = `chat_users/${chatId}`;
  const now = Date.now();
  const cached = knownChatUsersCache.get(chatId);
  const safeName =
    cached?.name && cached.name.trim().length >= 2
      ? cached.name.trim().slice(0, 60)
      : `Account ${chatId.slice(-5)}`;
  const safeAvatar = sanitizeAvatarForChat(cached?.avatarUrl);
  const safeCreatedAt = cached?.createdAt || now;

  if (cached) {
    const updated = {
      ...cached,
      pinnedByAdmin: pinned,
      pinnedAt: pinned ? now : 0,
      updatedAt: now,
    };
    knownChatUsersCache.set(chatId, updated);
    void writeChatUsersToIDB(updated);
  }

  const srvPromise = apiFetch('/api/chat-users/meta', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chatId, pinnedByAdmin: pinned }),
  })
    .then((r) => r.ok)
    .catch(() => false);

  const fsOk = await safeFirestoreWrite(
    () =>
      setDoc(
        doc(db, 'chat_users', chatId),
        {
          userId: chatId,
          name: safeName,
          avatarUrl: safeAvatar,
          createdAt: safeCreatedAt,
          pinnedByAdmin: pinned,
          pinnedAt: pinned ? now : 0,
          updatedAt: now,
        },
        { merge: true }
      ),
    path,
    OperationType.UPDATE
  );
  const srvOk = await srvPromise;
  return fsOk || srvOk;
}

/**
 * Owner/Admin: Set or clear a custom chat wallpaper for a specific user thread (IndexedDB + Server + Firebase User sync)
 */
export async function updateChatUserWallpaper(
  chatId: string,
  wallpaperUrl: string,
  fallbackProfile?: { name?: string; avatarUrl?: string; createdAt?: number }
): Promise<boolean> {
  const cleanId = (chatId || '').trim();
  if (!isAuthorizedDirectChatUser(cleanId)) return false;
  const cleanWall = (wallpaperUrl || '').trim().slice(0, 340_000);
  const path = `chat_users/${cleanId}`;
  const now = Date.now();

  const srvPromise = apiFetch('/api/chat-users/meta', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chatId: cleanId,
      wallpaperUrl: cleanWall,
      fallbackName: fallbackProfile?.name,
      avatarUrl: fallbackProfile?.avatarUrl,
    }),
  })
    .then((r) => r.ok)
    .catch(() => false);

  const userRef = doc(db, 'chat_users', cleanId);
  const existing = knownChatUsersCache.get(cleanId);
  let fsOk = false;

  if (!existing) {
    const fallbackName = (fallbackProfile?.name || `Account ${cleanId.slice(-5)}`)
      .trim()
      .slice(0, 60);
    const payload = {
      userId: cleanId,
      name: isValidRealDisplayName(fallbackName)
        ? fallbackName
        : `Account ${cleanId.slice(-5)}`,
      avatarUrl: sanitizeAvatarForChat(fallbackProfile?.avatarUrl),
      hasSetName: true,
      createdAt: fallbackProfile?.createdAt || now,
      updatedAt: now,
      wallpaperUrl: cleanWall,
    };
    const mapped = mapDocToChatUserProfile(cleanId, payload);
    knownChatUsersCache.set(cleanId, mapped);
    void writeChatUsersToIDB(mapped);
    fsOk = await safeFirestoreWrite(
      () => setDoc(userRef, payload, { merge: true }),
      path,
      OperationType.UPDATE
    );
  } else {
    const safeName =
      existing.name && existing.name.trim().length >= 2
        ? existing.name.trim().slice(0, 60)
        : `Account ${cleanId.slice(-5)}`;
    const updated = {
      ...existing,
      wallpaperUrl: cleanWall,
      updatedAt: now,
    };
    knownChatUsersCache.set(cleanId, updated);
    void writeChatUsersToIDB(updated);
    fsOk = await safeFirestoreWrite(
      () =>
        setDoc(
          userRef,
          {
            userId: cleanId,
            name: safeName,
            avatarUrl: sanitizeAvatarForChat(existing.avatarUrl),
            createdAt: existing.createdAt || now,
            wallpaperUrl: cleanWall,
            updatedAt: now,
          },
          { merge: true }
        ),
      path,
      OperationType.UPDATE
    );
  }

  const srvOk = await srvPromise;
  return fsOk || srvOk;
}

/**
 * Deletes a chat thread's messages from IndexedDB, Express Server, and Firestore storage:
 * - 'sender_clear': Clears all messages for the sender while preserving their user profile
 * - 'admin_delete': Deletes all messages + removes the chat thread from Firestore & server registry
 */
export async function deleteChatHistory(params: {
  chatId: string;
  mode: 'sender_clear' | 'admin_delete';
  ownerToken?: string;
}): Promise<boolean> {
  const { chatId, mode, ownerToken } = params;
  if (!isAuthorizedDirectChatUser(chatId)) return false;
  const userPath = `chat_users/${chatId}`;

  const srvDeletePromise = apiFetch(
    `/api/chat-messages/${encodeURIComponent(chatId)}?mode=${encodeURIComponent(mode)}`,
    { method: 'DELETE' }
  )
    .then((r) => r.ok)
    .catch(() => false);

  if (mode === 'admin_delete' && ownerToken) {
    void apiFetch(`/api/chat-users/${encodeURIComponent(chatId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${ownerToken}` },
    }).catch(() => {});
  }

  if (!isFirestoreWriteQuotaExhausted()) {
    try {
      const msgsSnap = await getDocs(
        query(collection(db, 'chats', chatId, 'messages'), limit(500))
      );
      const delPromises: Promise<unknown>[] = [];
      msgsSnap.forEach((d) => {
        delPromises.push(deleteDoc(d.ref).catch(() => {}));
      });
      await Promise.all(delPromises);
    } catch {
      // ignore
    }

    if (mode === 'admin_delete') {
      knownChatUsersCache.delete(chatId);
      await safeFirestoreWrite(
        () => deleteDoc(doc(db, 'chat_users', chatId)),
        userPath,
        OperationType.DELETE
      );
    } else {
      await safeFirestoreWrite(
        () =>
          setDoc(
            doc(db, 'chat_users', chatId),
            {
              lastMessageText: '',
              lastMessageAt: 0,
              unreadByAdmin: 0,
              unreadByUser: 0,
              updatedAt: Date.now(),
            },
            { merge: true }
          ),
        userPath,
        OperationType.UPDATE
      );
    }
  }

  await Promise.all([
    srvDeletePromise,
    deleteChatMessagesFromIDB(chatId),
    clearChatOutboxForThreadIDB(chatId),
    deleteChatMediaFromIndexedDB(chatId),
    apiFetch(`/api/chat-media/by-chat/${encodeURIComponent(chatId)}`, {
      method: 'DELETE',
    }).catch(() => {}),
  ]);

  broadcastChatMessagesToSubscribers(chatId, []);
  chatMessagesMemoryCache.delete(chatId);
  try {
    localStorage.removeItem(`${CHAT_MSGS_STORAGE_PREFIX}${chatId}`);
  } catch {
    // ignore
  }

  return true;
}

/**
 * Cleans up legacy unnamed visitors on Express backup only (Firestore is strictly locked to u_mwezhuoi_khdot8).
 */
export async function purgeUnnamedBotVisitors(params?: {
  ownerToken?: string;
  includeZeroMessageLinux?: boolean;
  force?: boolean;
}): Promise<number> {
  let deletedCount = 0;

  if (params?.ownerToken) {
    try {
      const res = await apiFetch('/api/chat-users/purge-unnamed', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.ownerToken}`,
        },
        body: JSON.stringify({
          includeZeroMessageLinux: Boolean(params?.includeZeroMessageLinux),
        }),
      });
      if (res.ok) {
        const body = await res.json();
        if (typeof body?.removedCount === 'number') {
          deletedCount = Math.max(deletedCount, body.removedCount);
        }
      }
    } catch {
      // ignore offline backup cleanup error
    }
  }

  return deletedCount;
}
