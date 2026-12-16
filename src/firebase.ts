import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithPopup,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  sendPasswordResetEmail,
  onAuthStateChanged,
  type User as FirebaseAuthUser,
} from 'firebase/auth';
import {
  initializeFirestore,
  getFirestore,
  memoryLocalCache,
  setLogLevel,
  doc,
  collection,
  query,
  where,
  orderBy,
  limit,
  limitToLast,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocFromCache,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  runTransaction,
  DocumentReference,
  DocumentSnapshot,
  DocumentData,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  AccountStatus,
  AppRole,
  ChatMessage,
  ChatUserProfile,
  ManagedUserRole,
  OwnerConfig,
  RegisteredUserAccount,
  StudyVerseNativeAuthResult,
  SuperProfileState,
  TeamChatAccessState,
  TeamMemberAccount,
  UserAuthProvider,
  UserConfig,
} from './types';
import {
  constantTimeEqual,
  hashCredential,
  isValidEmailAddress,
  normalizeSecureOwnerConfig,
  normalizeUsername,
  sanitizeDisplayText,
  sanitizeOwnerConfigForPublicSync,
  sanitizeUserRolesMap,
  validateStrongPassword,
  validateUsernameFormat,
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

// Initialize Firebase App safely (singleton)
export const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);

// Initialize Firestore targeting the configured named database with memoryLocalCache + forced long-polling
// to prevent IndexedDB multi-tab lock stalls and WebChannel drops inside sandboxed iframes and Android WebViews.
function createFirestoreDb() {
  const databaseId = firebaseConfig.firestoreDatabaseId || undefined;
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        localCache: memoryLocalCache(),
      },
      databaseId
    );
  } catch {
    return getFirestore(app, databaseId);
  }
}

export const db = createFirestoreDb();
export const auth = getAuth(app);

// Silence internal @firebase/firestore SDK console spam (such as free-tier write quota backoff loops)
try {
  setLogLevel('silent');
} catch {
  // ignore
}

export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;
export const GOOGLE_WEB_CLIENT_ID: string = String(firebaseConfig.oAuthClientId || '').trim();

export function isNativeGoogleSignInCancelled(err: unknown): boolean {
  const rawMsg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    rawMsg === 'native_auth_cancelled' ||
    rawMsg.includes('cancelled') ||
    rawMsg.includes('canceled')
  );
}

async function clearNativeGoogleCredentialState(): Promise<void> {
  try {
    if (typeof window !== 'undefined' && window.StudyVerseNativeAuth?.isAvailable) {
      await Promise.resolve(window.StudyVerseNativeAuth.signOut());
    }
  } catch {
    // Never block web logout if native bridge signOut throws
  }
}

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
  authInfo?: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
  };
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
  const currentUser = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: currentUser
      ? {
          userId: currentUser.uid,
          email: currentUser.email,
          emailVerified: currentUser.emailVerified,
          isAnonymous: currentUser.isAnonymous,
        }
      : undefined,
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
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return false;
    }

    const probeOnce = async (): Promise<boolean> => {
      if (sharedChannels.get('doc:config/global')?.hasValue) {
        return true;
      }
      await getDocFromServer(doc(db, 'test', 'connection'));
      return true;
    };

    try {
      return await probeOnce();
    } catch (firstError) {
      if (sharedChannels.get('doc:config/global')?.hasValue) {
        return true;
      }
      if (isTransientOfflineError(firstError) || isTargetIdExistsError(firstError)) {
        // Retry once after brief transport warmup before flagging a Firebase configuration error
        await new Promise((resolve) => window.setTimeout(resolve, 1200));
        if (
          sharedChannels.get('doc:config/global')?.hasValue ||
          (typeof navigator !== 'undefined' && navigator.onLine === false)
        ) {
          return Boolean(sharedChannels.get('doc:config/global')?.hasValue);
        }
        try {
          return await probeOnce();
        } catch (retryError) {
          if (
            retryError instanceof Error &&
            retryError.message.toLowerCase().includes('the client is offline') &&
            !sharedChannels.get('doc:config/global')?.hasValue
          ) {
            console.error('Please check your Firebase configuration.');
          }
          return false;
        }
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
  return isTeamAdminChatId(userId);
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

export interface GlobalConfigSnapshotMeta {
  fromCache: boolean;
  hasPendingWrites: boolean;
}

let lastGlobalConfigWriteError = '';

export function getLastGlobalConfigWriteError(): string {
  return lastGlobalConfigWriteError;
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Subscribes in real-time to the global portal configuration.
 */
export function subscribeToGlobalConfig(
  onData: (data: any, meta?: GlobalConfigSnapshotMeta) => void,
  onError?: (error: any) => void
) {
  return subscribeSharedChannel<{ data: any; meta: GlobalConfigSnapshotMeta }>(
    'doc:config/global',
    OperationType.GET,
    'config/global',
    (emitData, emitError) => {
      const configRef = doc(db, 'config', 'global');
      return onSnapshot(
        configRef,
        (snapshot) => {
          emitData({
            data: snapshot.exists() ? snapshot.data() : null,
            meta: {
              fromCache: snapshot.metadata.fromCache,
              hasPendingWrites: snapshot.metadata.hasPendingWrites,
            },
          });
        },
        emitError
      );
    },
    (packet) => onData(packet.data, packet.meta),
    onError
  );
}

/**
 * Saves global configuration directly to Cloud Firestore.
 * Uses full document replacement (no merge) so legacy forbidden keys like adminPin/ownerPassword
 * inside ownerConfig are permanently cleared and never fail firestore.rules validation.
 */
export async function saveGlobalConfigToFirestore(
  ownerConfig: any,
  modules: any[],
  updatedAt: number = Date.now()
): Promise<boolean> {
  lastGlobalConfigWriteError = '';
  if (isFirestoreWriteQuotaExhausted()) {
    lastGlobalConfigWriteError = 'Firestore write quota cooldown active. Wait a few seconds and retry.';
    return false;
  }

  const configRef = doc(db, 'config', 'global');
  const safeOwnerConfig = stripUndefinedDeep(sanitizeOwnerConfigForPublicSync(ownerConfig || {}));
  const cleanModules = stripUndefinedDeep(Array.isArray(modules) ? modules.slice(0, 50) : []);
  const payload = {
    ownerConfig: safeOwnerConfig,
    modules: cleanModules,
    updatedAt: typeof updatedAt === 'number' && updatedAt >= 0 ? updatedAt : Date.now(),
  };

  try {
    const serializedBytes = new TextEncoder().encode(JSON.stringify(payload)).length;
    if (serializedBytes > 960_000) {
      lastGlobalConfigWriteError = `Config size (${Math.round(serializedBytes / 1024)} KB) exceeds Firestore 1 MB limit. Use smaller images or image URLs.`;
      return false;
    }
  } catch {
    // ignore size check fallback
  }

  let timer: number | undefined;
  try {
    const result = await Promise.race<'ok' | 'timeout'>([
      setDoc(configRef, payload).then(() => 'ok' as const),
      new Promise<'timeout'>((resolve) => {
        timer = window.setTimeout(() => resolve('timeout'), 12000);
      }),
    ]);
    if (result === 'timeout') {
      lastGlobalConfigWriteError = 'Cloud Firestore save timed out. Check network and retry.';
      return false;
    }
    return true;
  } catch (err) {
    if (isQuotaExhaustedError(err)) {
      markFirestoreWriteQuotaExhausted(120 * 1000);
      lastGlobalConfigWriteError = 'Firebase daily write quota exceeded.';
      return false;
    }
    const info = handleFirestoreError(err, OperationType.WRITE, 'config/global');
    lastGlobalConfigWriteError = info.error || 'Failed to sync changes to Cloud Firestore.';
    return false;
  } finally {
    if (timer !== undefined) {
      window.clearTimeout(timer);
    }
  }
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

/**
 * Fetches latest normalized OwnerConfig directly from Cloud Firestore (/config/global)
 * so Owner & Team Admin logins verify strictly against live Firebase data.
 */
export async function fetchGlobalOwnerConfigFromFirestore() {
  try {
    const snap = await getDoc(doc(db, 'config', 'global'));
    if (snap.exists()) {
      const data = snap.data() as any;
      if (data?.ownerConfig) {
        return normalizeSecureOwnerConfig(data.ownerConfig);
      }
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'config/global');
    return null;
  }
}

const pendingSyncByUserId = new Map<string, Promise<boolean>>();

function sanitizeAvatarForChat(raw?: string): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 340000) return '';
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i.test(trimmed)) {
    return trimmed;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return '';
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
 * Registers or updates an authorized Admin Chat user's profile in Firebase `/chat_users/{userId}` and IndexedDB.
 * Deduplicates unchanged Firebase writes so User ID sync never exhausts daily Firestore write quota.
 */
export async function syncChatUserProfile(user: UserConfig): Promise<boolean> {
  const userId = getOrCreateDeviceUserId(user.userId);
  if (!isAuthorizedDirectChatUser(userId)) {
    return false;
  }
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

    // 1. Update in-memory + IndexedDB user store immediately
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

    // 2. Write to Firebase `/chat_users/{userId}` ONLY when profile signature changed
    const currentSig = `${cleanName}|${safeAvatar.length}:${safeAvatar.slice(-24)}`;
    const prevSig = getFirebaseUserSyncSig(userId);
    let firestoreOk = true;
    if (prevSig !== currentSig) {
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

    return firestoreOk;
  };

  const promise = runSync().finally(() => {
    pendingSyncByUserId.delete(userId);
  });
  pendingSyncByUserId.set(userId, promise);
  return promise;
}

/**
 * Verifies that /chat_users/{userId} is synced without competing Watch stream reads
 */
export async function ensureChatUserSynced(user: UserConfig): Promise<boolean> {
  const uid = getOrCreateDeviceUserId(user.userId);
  if (!isAuthorizedDirectChatUser(uid)) return false;
  if (!hasCompletedFinalSyncEpoch(user)) return false;
  const cleanName = sanitizeDisplayText(user.name || '', 60).replace(/\s+/g, ' ');
  if (isTeamAdminChatId(uid) ? cleanName.length < 2 : !isValidRealDisplayName(cleanName)) {
    return false;
  }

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

const lastTelemetryWriteByUser = new Map<string, { at: number; isOnline: boolean }>();

/**
 * Updates live arrival / departure / session telemetry on /chat_users/{userId} ONLY for authorized Admins.
 * Uses a 60s cooldown for same-state updates to conserve Spark daily write quota.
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

  const mergedLocal = mapDocToChatUserProfile(cleanId, { ...(prevData || {}), ...payload });
  knownChatUsersCache.set(cleanId, mergedLocal);
  void writeChatUsersToIDB(mergedLocal);

  // Write throttle: skip Firestore write when presence hasn't changed within 60s (and min 12s between state flips)
  const lastWrite = lastTelemetryWriteByUser.get(cleanId);
  if (lastWrite) {
    const elapsed = now - lastWrite.at;
    if (lastWrite.isOnline === params.isOnline && elapsed < 60_000) {
      return true;
    }
    if (lastWrite.isOnline !== params.isOnline && elapsed < 12_000 && params.isOnline) {
      return true;
    }
  }
  lastTelemetryWriteByUser.set(cleanId, { at: now, isOnline: params.isOnline });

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
 * Watches ONLY listed active team admins (`admin_<userId>`).
 * Hydrates in <3ms from IndexedDB and uses targeted Firestore document listeners (zero collection scans).
 */
export function subscribeToAllChatUsers(
  onData: (users: ChatUserProfile[]) => void,
  onError?: (err: unknown) => void,
  extraChatIds: string[] = []
) {
  const targetIds = Array.from(
    new Set(
      extraChatIds
        .map((id) => (id || '').trim())
        .filter((id) => isTeamAdminChatId(id))
    )
  ).sort();

  if (targetIds.length === 0) {
    onData([]);
    return () => {};
  }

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
        emitData(merged);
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
 * Fetches authorized direct chat profiles (listed team admin IDs `admin_<userId>`) from Firestore.
 */
export async function fetchAllChatUsersFromServer(
  extraChatIds: string[] = []
): Promise<ChatUserProfile[]> {
  const targetIds = Array.from(
    new Set(
      extraChatIds
        .map((id) => (id || '').trim())
        .filter((id) => isTeamAdminChatId(id))
    )
  ).sort();

  if (targetIds.length === 0) {
    return [];
  }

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
 * Merges two ChatUserProfile lists cleanly without losing unread/message/telemetry metadata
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
 * Real-time subscription for a Listed Admin's own chat room summary (unread badge, last reply, wallpaper).
 * 100% Firebase Cloud Firestore `onSnapshot` + instant IndexedDB hydration (zero polling / zero Express).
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
      let hasFsEmission = false;

      // 1. Instant <3ms IndexedDB hydration
      readChatUserFromIDB(userId)
        .then((idbProfile) => {
          if (idbProfile && !hasFsEmission) {
            knownChatUsersCache.set(userId, idbProfile);
            emitData(idbProfile);
          }
        })
        .catch(() => {});

      const unsubFs = onSnapshot(
        doc(db, 'chat_users', userId),
        (snapshot) => {
          hasFsEmission = true;
          if (snapshot.exists()) {
            const fsProfile = mapDocToChatUserProfile(
              userId,
              snapshot.data() as Partial<ChatUserProfile>
            );
            knownChatUsersCache.set(userId, fsProfile);
            void writeChatUsersToIDB(fsProfile);
            emitData(fsProfile);
          } else {
            emitData(knownChatUsersCache.get(userId) || null);
          }
        },
        (err) => {
          handleFirestoreError(err, OperationType.GET, path);
          emitError(err);
        }
      );

      return () => {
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

const inFlightOutboxIdsByChat = new Map<string, Set<string>>();

function addInFlightOutboxId(chatId: string, messageId: string): void {
  let set = inFlightOutboxIdsByChat.get(chatId);
  if (!set) {
    set = new Set<string>();
    inFlightOutboxIdsByChat.set(chatId, set);
  }
  set.add(messageId);
}

function removeInFlightOutboxId(chatId: string, messageId: string): void {
  const set = inFlightOutboxIdsByChat.get(chatId);
  if (!set) return;
  set.delete(messageId);
  if (set.size === 0) {
    inFlightOutboxIdsByChat.delete(chatId);
  }
}

function broadcastChatUserDocToSubscribers(profile: ChatUserProfile): void {
  const channel = sharedChannels.get(`doc:chat_users/${profile.userId}`) as
    | SharedChannelEntry<ChatUserProfile | null>
    | undefined;
  if (channel) {
    channel.hasValue = true;
    channel.lastValue = profile;
    channel.listeners.forEach((l) => {
      try {
        l.onData(profile);
      } catch {
        // ignore
      }
    });
  }
}

/**
 * Automatically flushes any queued messages stored in the IndexedDB outbox to Cloud Firestore.
 */
export async function flushPendingChatOutbox(): Promise<void> {
  if (isFlushingOutbox || isFirestoreWriteQuotaExhausted()) return;
  isFlushingOutbox = true;
  try {
    const pending = await readAllChatOutboxIDB();
    for (const item of pending) {
      if (!isAuthorizedDirectChatUser(item.chatId)) {
        await removeChatOutboxIDB(item.id);
        continue;
      }
      if (isFirestoreWriteQuotaExhausted()) {
        break;
      }

      const fsOk = await safeFirestoreWrite(
        () =>
          setDoc(
            doc(db, 'chats', item.chatId, 'messages', item.message.id),
            item.message
          ),
        `chats/${item.chatId}/messages/${item.message.id}`,
        OperationType.CREATE,
        10_000
      );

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
 * Real-time subscription to 1-on-1 messages for a specific authorized Admin room (`admin_<userId>`).
 * 100% Firebase Cloud Firestore `onSnapshot` (limitToLast 100 to minimize read tokens) + instant IndexedDB hydration.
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
      let hasLiveServerSnapshot = false;

      const publishMerged = () => {
        const prevMem = chatMessagesMemoryCache.get(chatId) || [];
        const step1 = mergeMessageListsById(prevMem, idbMsgs);
        const merged = mergeMessageListsById(step1, fsMsgs);
        chatMessagesLoadedSet.add(chatId);
        persistChatMessagesToStorage(chatId, merged);
        emitData(merged);
      };

      // 1. Instant <3ms IndexedDB thread hydration (up to 1,000 messages)
      readChatMessagesFromIDB(chatId)
        .then((stored) => {
          if (stored.length > 0 && !hasLiveServerSnapshot) {
            idbMsgs = stored;
            publishMerged();
          } else {
            chatMessagesLoadedSet.add(chatId);
          }
        })
        .catch(() => {});

      // 2. Flush any pending outbox messages queued in IndexedDB
      void flushPendingChatOutbox();

      // 3. Real-time Firestore Watch stream (`chats/{chatId}/messages`) capped to latest 100 messages for token efficiency
      const msgsQuery = query(
        collection(db, 'chats', chatId, 'messages'),
        orderBy('createdAt', 'asc'),
        limitToLast(100)
      );
      const unsubFs = onSnapshot(
        msgsQuery,
        async (snapshot) => {
          if (!snapshot.metadata.fromCache) {
            hasLiveServerSnapshot = true;
          }
          const list: ChatMessage[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data() as ChatMessage;
            if (data && data.id && (data.text || data.mediaId || data.mediaUrl)) {
              list.push(data);
            }
          });

          // If authoritative server confirmed 0 messages AND outbox is empty, clear deleted stale local thread
          if (!snapshot.metadata.fromCache && list.length === 0) {
            let pendingCountForChat = inFlightOutboxIdsByChat.get(chatId)?.size || 0;
            if (pendingCountForChat === 0) {
              try {
                const outbox = await readAllChatOutboxIDB();
                pendingCountForChat = outbox.filter((o) => o.chatId === chatId).length;
              } catch {
                pendingCountForChat = 0;
              }
            }
            if (pendingCountForChat === 0) {
              idbMsgs = [];
              fsMsgs = [];
              chatMessagesLoadedSet.add(chatId);
              chatMessagesMemoryCache.set(chatId, []);
              void deleteChatMessagesFromIDB(chatId);
              try {
                localStorage.removeItem(`${CHAT_MSGS_STORAGE_PREFIX}${chatId}`);
              } catch {
                // ignore
              }
              emitData([]);
              return;
            }
          }

          fsMsgs = list;
          publishMerged();
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, path);
          emitError(err);
        }
      );

      return () => {
        unsubFs();
      };
    },
    onData,
    onError
  );
}

/**
 * Sends a real-time message (up to 10,000 chars + Image/Document up to 8 MB)
 * using 100% Cloud Firestore (`chats/{chatId}/messages` + `chat_users/{chatId}`) and IndexedDB outbox resilience.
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
  onBeforeFirestoreWrite?: () => Promise<boolean>;
  onDeliveryResult?: (ok: boolean) => void;
}): Promise<boolean> {
  if (!isAuthorizedDirectChatUser(params.chatId)) {
    params.onDeliveryResult?.(false);
    return false;
  }
  const media = params.mediaAttachment;
  if (media && media.mediaType !== 'image') {
    params.onDeliveryResult?.(false);
    return false;
  }
  const defaultMediaLabel = media ? '📷 Photo' : '';
  const cleanText = (params.text.trim() || defaultMediaLabel).slice(0, 10000);
  if (!cleanText) {
    params.onDeliveryResult?.(false);
    return false;
  }

  const now = Date.now();
  const messageId = `m_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const safeSenderName = (
    params.senderName || (params.senderRole === 'admin' ? 'Owner' : 'Admin')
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

  // 1. Instant <1ms optimistic UI echo + synchronous in-flight protection + parallel outbox queue
  addInFlightOutboxId(params.chatId, messageId);
  const previousMsgs = getCachedChatMessagesSync(params.chatId);
  if (!previousMsgs.some((m) => m.id === messageId)) {
    broadcastChatMessagesToSubscribers(params.chatId, [...previousMsgs, msgPayload]);
  }
  const outboxPromise = enqueueChatOutboxIDB({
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
  broadcastChatUserDocToSubscribers(updatedUserProfile);
  void writeChatUsersToIDB(updatedUserProfile);

  // 3. Deliver in background via Cloud Firestore (`chats/{chatId}/messages` + `chat_users/{chatId}`)
  if (params.onBeforeFirestoreWrite) {
    let preflightOk = true;
    try {
      preflightOk = await params.onBeforeFirestoreWrite();
    } catch {
      preflightOk = false;
    }
    if (!preflightOk) {
      await outboxPromise;
      await removeChatOutboxIDB(messageId);
      removeInFlightOutboxId(params.chatId, messageId);
      params.onDeliveryResult?.(false);
      return false;
    }
  }

  if (isFirestoreWriteQuotaExhausted()) {
    await outboxPromise;
    removeInFlightOutboxId(params.chatId, messageId);
    params.onDeliveryResult?.(false);
    return false;
  }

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

  await outboxPromise;

  if (msgOk) {
    await removeChatOutboxIDB(messageId);
    removeInFlightOutboxId(params.chatId, messageId);
    params.onDeliveryResult?.(true);
    return true;
  }

  removeInFlightOutboxId(params.chatId, messageId);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    params.onDeliveryResult?.(true);
    return true;
  }

  params.onDeliveryResult?.(false);
  return false;
}

const lastReadWriteAtByChat = new Map<string, number>();

/**
 * Resets unread count & advances peer read watermark in IndexedDB + Cloud Firestore (with 3s write debounce).
 */
export async function markDirectChatAsRead(
  chatId: string,
  readerRole: 'user' | 'admin',
  latestPeerMessageAt?: number
): Promise<void> {
  if (!isAuthorizedDirectChatUser(chatId)) return;
  const cached = knownChatUsersCache.get(chatId);
  const now = Date.now();
  const watermark = Math.max(now, latestPeerMessageAt || 0);
  const debounceKey = `${chatId}:${readerRole}`;

  if (readerRole === 'admin') {
    const prevRead = cached?.adminLastReadAt || 0;
    const unread = cached?.unreadByAdmin || 0;
    const hasNewPeerMsg =
      typeof latestPeerMessageAt === 'number' &&
      latestPeerMessageAt > 0 &&
      prevRead < latestPeerMessageAt;
    if (unread <= 0 && !hasNewPeerMsg) return;

    const lastWriteAt = lastReadWriteAtByChat.get(debounceKey) || 0;
    if (unread <= 0 && now - lastWriteAt < 3000) return;

    const nextRead = Math.max(prevRead, watermark);
    lastReadWriteAtByChat.set(debounceKey, now);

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
    const hasNewPeerMsg =
      typeof latestPeerMessageAt === 'number' &&
      latestPeerMessageAt > 0 &&
      prevRead < latestPeerMessageAt;
    if (unread <= 0 && !hasNewPeerMsg) return;

    const lastWriteAt = lastReadWriteAtByChat.get(debounceKey) || 0;
    if (unread <= 0 && now - lastWriteAt < 3000) return;

    const nextRead = Math.max(prevRead, watermark);
    lastReadWriteAtByChat.set(debounceKey, now);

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
              unreadByUser: 0,
              userLastReadAt: nextRead,
              updatedAt: now,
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
 * Owner/Admin: Pin or Unpin a chat to keep it at the top of the inbox (IndexedDB + Firestore)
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

  return safeFirestoreWrite(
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
}

/**
 * Owner/Admin: Set or clear a custom chat wallpaper for a specific admin thread (IndexedDB + Firestore)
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

  const userRef = doc(db, 'chat_users', cleanId);
  const existing = knownChatUsersCache.get(cleanId);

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
    return safeFirestoreWrite(
      () => setDoc(userRef, payload, { merge: true }),
      path,
      OperationType.UPDATE
    );
  }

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
  return safeFirestoreWrite(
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

/**
 * Deletes a chat thread's messages AND chunked attachments from IndexedDB + Cloud Firestore storage
 * to keep Spark 1 GiB storage clean:
 * - 'sender_clear': Clears messages + media_chunks while preserving profile
 * - 'admin_delete': Deletes messages + media_chunks + chat_users document
 */
export async function deleteChatHistory(params: {
  chatId: string;
  mode: 'sender_clear' | 'admin_delete';
  ownerToken?: string;
}): Promise<boolean> {
  const { chatId, mode } = params;
  if (!isAuthorizedDirectChatUser(chatId)) return false;
  const userPath = `chat_users/${chatId}`;

  if (!isFirestoreWriteQuotaExhausted()) {
    try {
      // Delete messages and media_chunks in batches of 400 (usually finishes in 1 pass)
      for (let pass = 0; pass < 6; pass++) {
        const [msgsSnap, chunksSnap] = await Promise.all([
          getDocs(query(collection(db, 'chats', chatId, 'messages'), limit(400))),
          getDocs(query(collection(db, 'chats', chatId, 'media_chunks'), limit(400))),
        ]);
        if (msgsSnap.empty && chunksSnap.empty) break;

        const delPromises: Promise<unknown>[] = [];
        msgsSnap.forEach((d) => {
          delPromises.push(deleteDoc(d.ref).catch(() => {}));
        });
        chunksSnap.forEach((d) => {
          delPromises.push(deleteDoc(d.ref).catch(() => {}));
        });
        await Promise.all(delPromises);

        if (msgsSnap.size < 400 && chunksSnap.size < 400) break;
      }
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
      const now = Date.now();
      let existing = knownChatUsersCache.get(chatId);
      if (!existing) {
        try {
          const snap = await getDoc(doc(db, 'chat_users', chatId));
          if (snap.exists()) {
            existing = snap.data() as ChatUserProfile;
          }
        } catch {
          // ignore
        }
      }

      if (existing) {
        const safeName =
          existing.name && existing.name.trim().length >= 2
            ? existing.name.trim().slice(0, 60)
            : `Account ${chatId.slice(-5)}`;
        const clearedProfile: ChatUserProfile = {
          ...existing,
          lastMessageText: '',
          lastMessageAt: 0,
          unreadByAdmin: 0,
          unreadByUser: 0,
          updatedAt: now,
        };
        knownChatUsersCache.set(chatId, clearedProfile);
        void writeChatUsersToIDB(clearedProfile);

        await safeFirestoreWrite(
          () =>
            setDoc(
              doc(db, 'chat_users', chatId),
              {
                userId: chatId,
                name: safeName,
                avatarUrl: sanitizeAvatarForChat(existing.avatarUrl),
                createdAt: existing.createdAt || now,
                lastMessageText: '',
                lastMessageAt: 0,
                unreadByAdmin: 0,
                unreadByUser: 0,
                updatedAt: now,
              },
              { merge: true }
            ),
          userPath,
          OperationType.UPDATE
        );
      }
    }
  }

  await Promise.all([
    deleteChatMessagesFromIDB(chatId),
    clearChatOutboxForThreadIDB(chatId),
    deleteChatMediaFromIndexedDB(chatId),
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

// =========================================================================
// FIREBASE AUTHENTICATION & 4-TIER RBAC USER DIRECTORY
// =========================================================================

export { onAuthStateChanged, type FirebaseAuthUser };

export interface StoredUserSession {
  uid: string;
  username: string;
  authProvider: UserAuthProvider;
  signedInAt: number;
}

const LOCAL_USER_SESSION_STORAGE_KEY = 'studyverse_user_session_v1';
const localUserSessionListeners = new Set<(session: StoredUserSession | null) => void>();

export function getStoredUserSession(): StoredUserSession | null {
  try {
    const raw = localStorage.getItem(LOCAL_USER_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredUserSession>;
    if (
      parsed &&
      typeof parsed.uid === 'string' &&
      /^[a-zA-Z0-9_-]{3,128}$/.test(parsed.uid) &&
      typeof parsed.username === 'string' &&
      parsed.username.length >= 3
    ) {
      return {
        uid: parsed.uid,
        username: parsed.username.toLowerCase(),
        authProvider:
          parsed.authProvider === 'google' || parsed.authProvider === 'email'
            ? parsed.authProvider
            : 'firestore',
        signedInAt:
          typeof parsed.signedInAt === 'number' && parsed.signedInAt > 0
            ? parsed.signedInAt
            : Date.now(),
      };
    }
  } catch {
    // ignore
  }
  return null;
}

export function setStoredUserSession(session: StoredUserSession | null): void {
  try {
    if (session) {
      localStorage.setItem(LOCAL_USER_SESSION_STORAGE_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(LOCAL_USER_SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
  localUserSessionListeners.forEach((cb) => {
    try {
      cb(session);
    } catch {
      // ignore listener error
    }
  });
}

export function subscribeToLocalUserSession(
  onChange: (session: StoredUserSession | null) => void
): () => void {
  localUserSessionListeners.add(onChange);
  onChange(getStoredUserSession());

  const handleStorage = (e: StorageEvent) => {
    if (e.key === LOCAL_USER_SESSION_STORAGE_KEY || e.key === null) {
      onChange(getStoredUserSession());
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorage);
  }
  return () => {
    localUserSessionListeners.delete(onChange);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorage);
    }
  };
}

export function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '').toLowerCase()
      : '';
  const rawMsg = err instanceof Error ? err.message : String(err || '');

  if (isNativeGoogleSignInCancelled(err)) {
    return '';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in popup was closed before completing.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Browser blocked the Google sign-in popup. Allow popups or sign in with your @username & password.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Use your @username / saved name & password or Continue with Google to sign in.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this Email ID already exists. Sign in instead.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid Email ID (e.g. name@gmail.com).';
  }
  if (code === 'auth/weak-password') {
    return 'Password is too weak. Use at least 6 characters.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Incorrect name/username/email or password.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many login attempts. Please wait a minute and try again.';
  }
  if (code === 'auth/network-request-failed' || isTransientOfflineError(err)) {
    return 'Network unavailable. Check your internet connection and retry.';
  }
  if (rawMsg === 'USERNAME_TAKEN') {
    return 'That @username is already taken. Try another unique username.';
  }
  if (rawMsg === 'ACCOUNT_DISABLED') {
    return 'Your account has been paused or banned by the Owner. Contact the Owner for access.';
  }
  if (rawMsg === 'ACCOUNT_REMOVED') {
    return 'This account has been permanently removed by the Owner.';
  }
  if (rawMsg) {
    return rawMsg;
  }
  return 'Authentication failed. Please try again.';
}

export function formatBanTimeRemaining(banUntil?: number | null, now = Date.now()): string {
  if (!banUntil || !Number.isFinite(banUntil) || banUntil <= 0) {
    return 'Permanent';
  }
  const diffMs = banUntil - now;
  if (diffMs <= 0) {
    return 'Expired';
  }
  const totalMinutes = Math.ceil(diffMs / 60_000);
  if (totalMinutes < 60) {
    return `${totalMinutes}m left`;
  }
  const totalHours = Math.floor(totalMinutes / 60);
  const remMinutes = totalMinutes % 60;
  if (totalHours < 24) {
    return remMinutes > 0 ? `${totalHours}h ${remMinutes}m left` : `${totalHours}h left`;
  }
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return remHours > 0 ? `${days}d ${remHours}h left` : `${days}d left`;
}

export interface AccountRestrictionEvaluation {
  isBlocked: boolean;
  isRemoved: boolean;
  isBanned: boolean;
  isPermanent: boolean;
  banUntil: number | null;
  banReason: string;
  remainingMs: number;
  message: string;
}

export function evaluateAccountRestriction(params: {
  status?: AccountStatus;
  banUntil?: number | null;
  banReason?: string;
  now?: number;
}): AccountRestrictionEvaluation {
  const now = typeof params.now === 'number' && Number.isFinite(params.now) ? params.now : Date.now();
  const status = params.status || 'active';
  const rawBanUntil =
    typeof params.banUntil === 'number' && Number.isFinite(params.banUntil) && params.banUntil > 0
      ? Math.floor(params.banUntil)
      : null;
  const cleanReason =
    typeof params.banReason === 'string' ? params.banReason.trim().slice(0, 160) : '';

  if (status === 'removed') {
    return {
      isBlocked: true,
      isRemoved: true,
      isBanned: false,
      isPermanent: true,
      banUntil: null,
      banReason: cleanReason,
      remainingMs: 0,
      message: 'This account has been permanently removed by the Owner.',
    };
  }

  if (status === 'banned' || status === 'disabled') {
    if (rawBanUntil !== null) {
      const remainingMs = rawBanUntil - now;
      if (remainingMs <= 0) {
        // Timed ban expired automatically
        return {
          isBlocked: false,
          isRemoved: false,
          isBanned: false,
          isPermanent: false,
          banUntil: null,
          banReason: '',
          remainingMs: 0,
          message: '',
        };
      }
      const remainingLabel = formatBanTimeRemaining(rawBanUntil, now);
      let untilLabel = '';
      try {
        untilLabel = new Intl.DateTimeFormat(undefined, {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }).format(new Date(rawBanUntil));
      } catch {
        untilLabel = new Date(rawBanUntil).toLocaleString();
      }
      const reasonSuffix = cleanReason ? ` Reason: ${cleanReason}` : '';
      return {
        isBlocked: true,
        isRemoved: false,
        isBanned: true,
        isPermanent: false,
        banUntil: rawBanUntil,
        banReason: cleanReason,
        remainingMs,
        message: `Your account is temporarily banned (${remainingLabel}, until ${untilLabel}).${reasonSuffix}`,
      };
    }

    const reasonSuffix = cleanReason ? ` Reason: ${cleanReason}` : '';
    return {
      isBlocked: true,
      isRemoved: false,
      isBanned: true,
      isPermanent: true,
      banUntil: null,
      banReason: cleanReason,
      remainingMs: 0,
      message:
        status === 'banned'
          ? `Your account has been permanently banned by the Owner.${reasonSuffix}`
          : `Your account has been paused by the Owner. Contact the Owner for access.${reasonSuffix}`,
    };
  }

  return {
    isBlocked: false,
    isRemoved: false,
    isBanned: false,
    isPermanent: false,
    banUntil: null,
    banReason: '',
    remainingMs: 0,
    message: '',
  };
}

function mapDocToRegisteredUserAccount(
  uid: string,
  data: Record<string, any>
): RegisteredUserAccount {
  const role: ManagedUserRole =
    data.role === 'admin' || data.role === 'vip' || data.role === 'user'
      ? data.role
      : 'user';
  const status: AccountStatus =
    data.status === 'disabled' || data.status === 'banned' || data.status === 'removed'
      ? data.status
      : 'active';
  const banUntil =
    typeof data.banUntil === 'number' && Number.isFinite(data.banUntil) && data.banUntil > 0
      ? Math.floor(data.banUntil)
      : null;
  const banReason =
    typeof data.banReason === 'string' ? data.banReason.trim().slice(0, 160) : '';
  const passwordHash =
    typeof data.passwordHash === 'string' && /^[a-f0-9]{64}$/i.test(data.passwordHash)
      ? data.passwordHash.toLowerCase()
      : undefined;
  const authProvider: UserAuthProvider =
    data.authProvider === 'google' || data.authProvider === 'email' || data.authProvider === 'firestore'
      ? data.authProvider
      : passwordHash
      ? 'firestore'
      : 'email';
  return {
    uid: String(data.uid || uid),
    username: String(data.username || '').toLowerCase(),
    email: String(data.email || '').toLowerCase(),
    displayName: String(data.displayName || data.name || 'Student User'),
    avatarUrl: typeof data.avatarUrl === 'string' ? data.avatarUrl : '',
    role,
    status,
    banUntil,
    banReason,
    ...(passwordHash ? { passwordHash } : {}),
    authProvider,
    createdAt: typeof data.createdAt === 'number' && data.createdAt > 0 ? data.createdAt : Date.now(),
    updatedAt: typeof data.updatedAt === 'number' && data.updatedAt > 0 ? data.updatedAt : Date.now(),
  };
}

export async function checkUsernameAvailability(rawUsername: string): Promise<{
  available: boolean;
  normalized: string;
  reason?: string;
}> {
  const check = validateUsernameFormat(rawUsername);
  if (!check.valid) {
    return { available: false, normalized: check.normalized, reason: check.reason };
  }

  try {
    const ref = doc(db, 'usernames', check.normalized);
    let snap;
    try {
      snap = await getDocFromServer(ref);
    } catch {
      snap = await getDoc(ref);
    }
    if (snap.exists()) {
      return {
        available: false,
        normalized: check.normalized,
        reason: `@${check.normalized} is already taken by another user.`,
      };
    }
    return { available: true, normalized: check.normalized };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `usernames/${check.normalized}`);
    return {
      available: false,
      normalized: check.normalized,
      reason: 'Could not verify username availability right now. Check connection.',
    };
  }
}

function generateUniqueFirestoreUserId(): string {
  const bytes = new Uint8Array(10);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `u_${Date.now().toString(36)}_${hex}`;
}

export async function registerWithUsernameEmailPassword(params: {
  username: string;
  email: string;
  password: string;
  displayName: string;
  avatarUrl: string;
}): Promise<RegisteredUserAccount> {
  const usernameCheck = validateUsernameFormat(params.username);
  if (!usernameCheck.valid) {
    throw new Error(usernameCheck.reason || 'Invalid username.');
  }
  const normalizedUsername = usernameCheck.normalized;

  const cleanEmail = (params.email || '').trim().toLowerCase();
  if (!isValidEmailAddress(cleanEmail)) {
    throw new Error('Please enter a valid Email ID.');
  }

  const cleanPass = params.password || '';
  if (cleanPass.length < 6) {
    throw new Error('Password must be at least 6 characters long.');
  }

  const cleanDisplayName = sanitizeDisplayText(params.displayName || '', 60).replace(/\s+/g, ' ');
  if (!isValidRealDisplayName(cleanDisplayName)) {
    throw new Error('Display Name must have at least 3 letters.');
  }

  const safeAvatar = sanitizeAvatarForChat(params.avatarUrl);

  // 1. Check @username availability
  const availability = await checkUsernameAvailability(normalizedUsername);
  if (!availability.available) {
    throw new Error(availability.reason || 'USERNAME_TAKEN');
  }

  // 2. Check duplicate Email ID among active Firebase accounts
  try {
    const existingAccounts = await fetchAllRegisteredUsers();
    const emailConflict = existingAccounts.find(
      (acc) => acc.status !== 'removed' && acc.email.toLowerCase() === cleanEmail
    );
    if (emailConflict) {
      throw new Error('An account with this Email ID already exists. Sign in instead.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('already exists')) {
      throw err;
    }
  }

  const uid = generateUniqueFirestoreUserId();
  const now = Date.now();
  const passwordHash = await hashCredential(normalizedUsername, cleanPass);

  const userAccountPayload: RegisteredUserAccount = {
    uid,
    username: normalizedUsername,
    email: cleanEmail,
    displayName: cleanDisplayName,
    avatarUrl: safeAvatar,
    role: 'user',
    status: 'active',
    banUntil: null,
    banReason: '',
    passwordHash,
    authProvider: 'firestore',
    createdAt: now,
    updatedAt: now,
  };

  const usernameReservationPayload = {
    username: normalizedUsername,
    uid,
    email: cleanEmail,
    createdAt: now,
  };

  try {
    await runTransaction(db, async (tx) => {
      const unameRef = doc(db, 'usernames', normalizedUsername);
      const userRef = doc(db, 'users', uid);
      const unameSnap = await tx.get(unameRef);
      if (unameSnap.exists()) {
        throw new Error('USERNAME_TAKEN');
      }
      const userSnap = await tx.get(userRef);
      if (userSnap.exists()) {
        throw new Error('Account profile already exists.');
      }
      tx.set(unameRef, usernameReservationPayload);
      tx.set(userRef, userAccountPayload);
    });

    // Persist session locally & broadcast immediately to /user and /admin directory listeners
    setStoredUserSession({
      uid,
      username: normalizedUsername,
      authProvider: 'firestore',
      signedInAt: now,
    });

    const channel = sharedChannels.get(REGISTERED_USERS_CHANNEL_KEY) as
      | SharedChannelEntry<RegisteredUserAccount[]>
      | undefined;
    if (channel?.hasValue && Array.isArray(channel.lastValue)) {
      const merged = [
        userAccountPayload,
        ...channel.lastValue.filter((item) => item.uid !== uid),
      ];
      broadcastRegisteredUsersCache(merged);
    }

    return userAccountPayload;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    throw new Error(mapFirebaseAuthError(err));
  }
}

async function resolveAccountByIdentifier(identifier: string): Promise<RegisteredUserAccount> {
  const rawTrimmed = (identifier || '').trim();
  const rawLower = rawTrimmed.toLowerCase();
  if (!rawLower) {
    throw new Error('Enter your saved Name, @username, or Email ID.');
  }

  // Fast path 1: @username direct document lookup (1 read)
  if (!isValidEmailAddress(rawLower)) {
    const cleanUsername = rawLower.replace(/^@+/, '');
    if (/^[a-z0-9_]{3,24}$/.test(cleanUsername)) {
      try {
        const unameRef = doc(db, 'usernames', cleanUsername);
        const unameSnap = await getDocFromServer(unameRef).catch(() => getDoc(unameRef));
        if (unameSnap.exists()) {
          const unameData = unameSnap.data() as { uid?: string };
          if (unameData?.uid) {
            const userRef = doc(db, 'users', unameData.uid);
            const userSnap = await getDocFromServer(userRef).catch(() => getDoc(userRef));
            if (userSnap.exists()) {
              return mapDocToRegisteredUserAccount(
                unameData.uid,
                userSnap.data() as Record<string, any>
              );
            }
          }
        }
      } catch {
        // fall through to full directory lookup
      }
    }
  }

  // Path 2: Search Firebase /users directory by Email ID, @username, or Saved Display Name
  const allAccounts = await fetchAllRegisteredUsers();
  const strippedAt = rawLower.replace(/^@+/, '');
  const normalizedNameQuery = rawLower.replace(/\s+/g, ' ');

  const matched =
    allAccounts.find((acc) => acc.email.toLowerCase() === rawLower) ||
    allAccounts.find((acc) => acc.username.toLowerCase() === strippedAt) ||
    allAccounts.find(
      (acc) => acc.displayName.trim().toLowerCase().replace(/\s+/g, ' ') === normalizedNameQuery
    );

  if (!matched) {
    throw new Error(
      `No Firebase account found for "${rawTrimmed}". Check your saved name, @username, or Email ID.`
    );
  }
  return matched;
}

export async function signInWithUsernameOrEmail(params: {
  identifier: string;
  password: string;
}): Promise<RegisteredUserAccount> {
  const password = params.password || '';
  if (!password) {
    throw new Error('Password is required.');
  }

  const [account, liveOwnerCfg] = await Promise.all([
    resolveAccountByIdentifier(params.identifier),
    fetchGlobalOwnerConfigFromFirestore().catch(() => null),
  ]);

  const override = liveOwnerCfg?.userRoles?.[account.uid];
  const restriction = evaluateAccountRestriction({
    status: override?.status || account.status,
    banUntil: override ? (override.banUntil ?? null) : (account.banUntil ?? null),
    banReason: override?.banReason || account.banReason || '',
  });
  if (restriction.isBlocked) {
    setStoredUserSession(null);
    await signOut(auth).catch(() => {});
    throw new Error(restriction.message || 'ACCOUNT_DISABLED');
  }

  // Verify credentials against stored salted SHA-256 hash in Firestore (or updated Team Admin hash)
  const matchingTeamEntry = Array.isArray(liveOwnerCfg?.teamMembers)
    ? liveOwnerCfg.teamMembers.find(
        (m) => m.userId.trim().toLowerCase() === account.username.trim().toLowerCase()
      )
    : undefined;
  if (matchingTeamEntry && matchingTeamEntry.active === false) {
    setStoredUserSession(null);
    await signOut(auth).catch(() => {});
    throw new Error('Your admin account is currently paused by the Owner.');
  }

  if (account.passwordHash) {
    const candidateHash = await hashCredential(account.username, password);
    const matchesUserDoc = constantTimeEqual(candidateHash, account.passwordHash);
    const matchesTeamReset = Boolean(
      matchingTeamEntry?.passwordHash &&
        constantTimeEqual(candidateHash, matchingTeamEntry.passwordHash)
    );
    if (!matchesUserDoc && !matchesTeamReset) {
      throw new Error('Incorrect password. Please try again.');
    }
  } else if (account.authProvider === 'google') {
    throw new Error('This account was created with Google. Tap "Continue with Google" below.');
  } else {
    // Legacy Firebase Auth email/password fallback
    await signInWithEmailAndPassword(auth, account.email, password);
  }

  const effectiveRole: ManagedUserRole = override?.role || account.role || 'user';
  setStoredUserSession({
    uid: account.uid,
    username: account.username,
    authProvider: account.authProvider || 'firestore',
    signedInAt: Date.now(),
  });

  return {
    ...account,
    role: effectiveRole,
    status: 'active',
    banUntil: null,
    banReason: '',
  };
}

export async function signInWithGoogleAccount(): Promise<RegisteredUserAccount> {
  let fbUser: FirebaseAuthUser;
  let nativeProfile: StudyVerseNativeAuthResult | null = null;

  // Prefer native Android StudyVerse WebView 1-click Google Account Picker when available
  if (typeof window !== 'undefined' && window.StudyVerseNativeAuth?.isAvailable) {
    try {
      const nativeResult = await window.StudyVerseNativeAuth.signIn(
        GOOGLE_WEB_CLIENT_ID || undefined
      );
      if (!nativeResult || typeof nativeResult.idToken !== 'string' || !nativeResult.idToken.trim()) {
        throw new Error('Google Sign-In did not return a valid ID token. Please try again.');
      }
      nativeProfile = nativeResult;
      const credential = GoogleAuthProvider.credential(nativeResult.idToken);
      const cred = await signInWithCredential(auth, credential);
      fbUser = cred.user;
    } catch (err) {
      if (isNativeGoogleSignInCancelled(err)) {
        throw new Error('NATIVE_AUTH_CANCELLED');
      }
      throw err;
    }
  } else {
    // Standard browser fallback (Chrome/Safari/Desktop)
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, provider);
    fbUser = cred.user;
  }

  const uid = fbUser.uid;
  const now = Date.now();

  const userRef = doc(db, 'users', uid);
  const [snap, liveOwnerCfg] = await Promise.all([
    getDocFromServer(userRef).catch(() => getDoc(userRef)),
    fetchGlobalOwnerConfigFromFirestore().catch(() => null),
  ]);

  const override = liveOwnerCfg?.userRoles?.[uid];
  if (snap.exists()) {
    const existing = mapDocToRegisteredUserAccount(uid, snap.data() as Record<string, any>);
    const restriction = evaluateAccountRestriction({
      status: override?.status || existing.status,
      banUntil: override ? (override.banUntil ?? null) : (existing.banUntil ?? null),
      banReason: override?.banReason || existing.banReason || '',
    });
    if (restriction.isBlocked) {
      setStoredUserSession(null);
      await Promise.all([
        signOut(auth).catch(() => {}),
        clearNativeGoogleCredentialState(),
      ]);
      throw new Error(restriction.message || 'ACCOUNT_DISABLED');
    }
    setStoredUserSession({
      uid,
      username: existing.username,
      authProvider: 'google',
      signedInAt: now,
    });
    return {
      ...existing,
      role: override?.role || existing.role,
      status: 'active',
      banUntil: null,
      banReason: '',
    };
  }

  // Block removed Google accounts even after /users/{uid} deletion
  const overrideRestriction = evaluateAccountRestriction({
    status: override?.status,
    banUntil: override?.banUntil ?? null,
    banReason: override?.banReason || '',
  });
  if (overrideRestriction.isBlocked) {
    setStoredUserSession(null);
    await Promise.all([
      signOut(auth).catch(() => {}),
      clearNativeGoogleCredentialState(),
    ]);
    throw new Error(overrideRestriction.message || 'ACCOUNT_REMOVED');
  }

  // First-time Google sign-in: claim a unique @username and store in Firebase Firestore atomically
  const cleanEmail = (
    fbUser.email ||
    nativeProfile?.email ||
    `${uid}@google.local`
  )
    .trim()
    .toLowerCase();
  const rawName = sanitizeDisplayText(
    fbUser.displayName ||
      nativeProfile?.displayName ||
      cleanEmail.split('@')[0] ||
      'Student User',
    60
  ).replace(/\s+/g, ' ');
  const cleanDisplayName = isValidRealDisplayName(rawName) ? rawName : 'Student User';
  const safeAvatar = sanitizeAvatarForChat(fbUser.photoURL || nativeProfile?.photoUrl || '');

  const baseSeed =
    normalizeUsername(
      fbUser.displayName ||
        nativeProfile?.displayName ||
        cleanEmail.split('@')[0] ||
        'student'
    ) || 'student';
  const seedPrefix = baseSeed.length >= 3 ? baseSeed.slice(0, 18) : `${baseSeed}_user`;

  let chosenUsername = seedPrefix;
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate =
      attempt === 0
        ? seedPrefix
        : `${seedPrefix.slice(0, 17)}_${Math.floor(100 + Math.random() * 9000)}`.slice(0, 24);
    const check = validateUsernameFormat(candidate);
    if (!check.valid) continue;
    const avail = await checkUsernameAvailability(check.normalized);
    if (avail.available) {
      chosenUsername = check.normalized;
      break;
    }
  }
  if (!validateUsernameFormat(chosenUsername).valid) {
    chosenUsername = `user_${uid.replace(/[^a-zA-Z0-9]/g, '').toLowerCase().slice(0, 12)}`;
  }

  const newAccount: RegisteredUserAccount = {
    uid,
    username: chosenUsername,
    email: cleanEmail,
    displayName: cleanDisplayName,
    avatarUrl: safeAvatar,
    role: 'user',
    status: 'active',
    banUntil: null,
    banReason: '',
    authProvider: 'google',
    createdAt: now,
    updatedAt: now,
  };

  await runTransaction(db, async (tx) => {
    const unameRef = doc(db, 'usernames', chosenUsername);
    const uRef = doc(db, 'users', uid);
    const unameSnap = await tx.get(unameRef);
    if (unameSnap.exists()) {
      throw new Error('USERNAME_TAKEN');
    }
    tx.set(unameRef, {
      username: chosenUsername,
      uid,
      email: cleanEmail,
      createdAt: now,
    });
    tx.set(uRef, newAccount);
  });

  setStoredUserSession({
    uid,
    username: chosenUsername,
    authProvider: 'google',
    signedInAt: now,
  });

  const channel = sharedChannels.get(REGISTERED_USERS_CHANNEL_KEY) as
    | SharedChannelEntry<RegisteredUserAccount[]>
    | undefined;
  if (channel?.hasValue && Array.isArray(channel.lastValue)) {
    broadcastRegisteredUsersCache([
      newAccount,
      ...channel.lastValue.filter((item) => item.uid !== uid),
    ]);
  }

  return newAccount;
}

export async function sendUserPasswordReset(identifier: string): Promise<string> {
  const account = await resolveAccountByIdentifier(identifier);
  if (account.authProvider === 'google') {
    throw new Error('This account uses Google Sign-In. Tap "Continue with Google" to sign in.');
  }
  if (account.authProvider === 'firestore' || account.passwordHash) {
    throw new Error(
      `Account @${account.username} is stored in Firebase Firestore. Contact the Owner if you need your account reset.`
    );
  }
  await sendPasswordResetEmail(auth, account.email);
  return account.email;
}

export async function signOutAppUser(): Promise<void> {
  setStoredUserSession(null);
  await Promise.all([
    signOut(auth).catch(() => {}),
    clearNativeGoogleCredentialState(),
  ]);
}

export async function updateMyUserProfile(
  uid: string,
  params: { displayName: string; avatarUrl: string }
): Promise<boolean> {
  if (!uid) return false;
  const cleanName = sanitizeDisplayText(params.displayName || '', 60).replace(/\s+/g, ' ');
  if (!isValidRealDisplayName(cleanName)) return false;
  const safeAvatar = sanitizeAvatarForChat(params.avatarUrl);
  const now = Date.now();

  if (auth.currentUser && auth.currentUser.uid === uid) {
    await updateProfile(auth.currentUser, { displayName: cleanName }).catch(() => {});
  }

  return safeFirestoreWrite(
    () =>
      updateDoc(doc(db, 'users', uid), {
        displayName: cleanName,
        avatarUrl: safeAvatar,
        updatedAt: now,
      }),
    `users/${uid}`,
    OperationType.UPDATE
  );
}

export function subscribeToMyUserAccount(
  uid: string,
  onData: (account: RegisteredUserAccount | null) => void,
  onError?: (err: unknown) => void
): () => void {
  if (!uid) {
    onData(null);
    return () => {};
  }
  const path = `users/${uid}`;
  return subscribeSharedChannel<RegisteredUserAccount | null>(
    `doc:${path}`,
    OperationType.GET,
    path,
    (emitData, emitError) =>
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (!snap.exists()) {
            emitData(null);
            return;
          }
          emitData(mapDocToRegisteredUserAccount(uid, snap.data() as Record<string, any>));
        },
        emitError
      ),
    onData,
    onError
  );
}

const REGISTERED_USERS_CHANNEL_KEY = 'col:users:all';
const MANAGED_USER_ROLES: ManagedUserRole[] = ['user', 'vip', 'admin'];

function buildRegisteredUsersQuery() {
  // Matches firestore.rules: allow list: if request.query.limit <= 500 && resource.data.role in ['user', 'vip', 'admin']
  return query(
    collection(db, 'users'),
    where('role', 'in', MANAGED_USER_ROLES),
    limit(500)
  );
}

function broadcastRegisteredUsersCache(nextList: RegisteredUserAccount[]) {
  const channel = sharedChannels.get(REGISTERED_USERS_CHANNEL_KEY) as
    | SharedChannelEntry<RegisteredUserAccount[]>
    | undefined;
  if (!channel) return;
  channel.hasValue = true;
  channel.lastValue = nextList;
  channel.listeners.forEach((listener) => {
    try {
      listener.onData(nextList);
    } catch {
      // ignore listener error
    }
  });
}

export function subscribeToAllRegisteredUsers(
  onData: (users: RegisteredUserAccount[]) => void,
  onError?: (err: unknown) => void
): () => void {
  return subscribeSharedChannel<RegisteredUserAccount[]>(
    REGISTERED_USERS_CHANNEL_KEY,
    OperationType.LIST,
    'users',
    (emitData, emitError) => {
      const q = buildRegisteredUsersQuery();
      return onSnapshot(
        q,
        (snapshot) => {
          const list: RegisteredUserAccount[] = [];
          snapshot.forEach((docSnap) => {
            const parsed = mapDocToRegisteredUserAccount(
              docSnap.id,
              docSnap.data() as Record<string, any>
            );
            if (parsed.status !== 'removed') {
              list.push(parsed);
            }
          });
          list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
          emitData(list);
        },
        emitError
      );
    },
    onData,
    onError
  );
}

export async function fetchAllRegisteredUsers(): Promise<RegisteredUserAccount[]> {
  try {
    const q = buildRegisteredUsersQuery();
    let snap;
    try {
      snap = await getDocsFromServer(q);
    } catch {
      snap = await getDocs(q);
    }
    const list: RegisteredUserAccount[] = [];
    snap.forEach((docSnap) => {
      const parsed = mapDocToRegisteredUserAccount(
        docSnap.id,
        docSnap.data() as Record<string, any>
      );
      if (parsed.status !== 'removed') {
        list.push(parsed);
      }
    });
    list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    broadcastRegisteredUsersCache(list);
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
    throw err;
  }
}

export async function updateUserRoleAndStatus(params: {
  uid: string;
  role: ManagedUserRole;
  status: AccountStatus;
  banUntil?: number | null;
  banReason?: string;
  ownerConfig: OwnerConfig;
  onSaveOwnerConfig: (cfg: OwnerConfig) => Promise<boolean | void> | void;
}): Promise<boolean> {
  const { uid, role, status, ownerConfig, onSaveOwnerConfig } = params;
  if (!uid) return false;
  const now = Date.now();

  const isRestricted = status === 'banned' || status === 'disabled';
  const normalizedBanUntil =
    isRestricted &&
    typeof params.banUntil === 'number' &&
    Number.isFinite(params.banUntil) &&
    params.banUntil > 0
      ? Math.floor(params.banUntil)
      : null;
  const normalizedBanReason = isRestricted
    ? sanitizeDisplayText(params.banReason || '', 160)
    : '';

  const existingMap = sanitizeUserRolesMap(ownerConfig.userRoles) || {};
  const nextRolesMap = {
    ...existingMap,
    [uid]: {
      role,
      status,
      banUntil: normalizedBanUntil,
      banReason: normalizedBanReason,
      updatedAt: now,
    },
  };

  const nextOwnerConfig = sanitizeOwnerConfigForPublicSync({
    ...ownerConfig,
    userRoles: nextRolesMap,
  });

  // 1. Write config/global FIRST so Firestore rules can relationally authorize the /users/{uid} update
  const configResult = await Promise.resolve(onSaveOwnerConfig(nextOwnerConfig));

  // 2. Sync /users/{uid} doc in Firestore
  const userDocOk = await safeFirestoreWrite(
    () =>
      updateDoc(doc(db, 'users', uid), {
        role,
        status,
        banUntil: normalizedBanUntil,
        banReason: normalizedBanReason,
        updatedAt: now,
      }),
    `users/${uid}`,
    OperationType.UPDATE
  );

  // 3. Optimistically update active directory subscribers so UI reflects instantaneously
  const channel = sharedChannels.get(REGISTERED_USERS_CHANNEL_KEY) as
    | SharedChannelEntry<RegisteredUserAccount[]>
    | undefined;
  if (channel?.hasValue && Array.isArray(channel.lastValue)) {
    const patched = channel.lastValue.map((item) =>
      item.uid === uid
        ? {
            ...item,
            role,
            status,
            banUntil: normalizedBanUntil,
            banReason: normalizedBanReason,
            updatedAt: now,
          }
        : item
    );
    broadcastRegisteredUsersCache(patched);
  }

  return configResult !== false || userDocOk;
}

export async function removeRegisteredUserAccount(params: {
  uid: string;
  username?: string;
  ownerConfig: OwnerConfig;
  onSaveOwnerConfig: (cfg: OwnerConfig) => Promise<boolean | void> | void;
}): Promise<boolean> {
  const { uid, username, ownerConfig, onSaveOwnerConfig } = params;
  if (!uid) return false;
  const now = Date.now();
  const normalizedUsername = (username || '').trim().toLowerCase().replace(/^@+/, '');

  const existingMap = sanitizeUserRolesMap(ownerConfig.userRoles) || {};
  const nextRolesMap = {
    ...existingMap,
    [uid]: {
      role: 'user' as ManagedUserRole,
      status: 'removed' as AccountStatus,
      banUntil: null,
      banReason: 'Removed by Owner',
      updatedAt: now,
    },
  };

  const nextOwnerConfig = sanitizeOwnerConfigForPublicSync({
    ...ownerConfig,
    userRoles: nextRolesMap,
  });

  // 1. Mark removed in config/global FIRST (unlocks relational delete rule + immediately kicks active user)
  const configResult = await Promise.resolve(onSaveOwnerConfig(nextOwnerConfig));
  if (configResult === false) {
    return false;
  }

  // 2. Permanently delete /users/{uid} and release /usernames/{username}
  const userDeleteOk = await safeFirestoreWrite(
    () => deleteDoc(doc(db, 'users', uid)),
    `users/${uid}`,
    OperationType.DELETE
  );

  if (normalizedUsername && /^[a-z0-9_]{3,24}$/.test(normalizedUsername)) {
    await safeFirestoreWrite(
      () => deleteDoc(doc(db, 'usernames', normalizedUsername)),
      `usernames/${normalizedUsername}`,
      OperationType.DELETE
    );
  }

  // 3. Remove immediately from live shared directory cache
  const channel = sharedChannels.get(REGISTERED_USERS_CHANNEL_KEY) as
    | SharedChannelEntry<RegisteredUserAccount[]>
    | undefined;
  if (channel?.hasValue && Array.isArray(channel.lastValue)) {
    broadcastRegisteredUsersCache(channel.lastValue.filter((u) => u.uid !== uid));
  }

  return userDeleteOk || configResult === true || configResult === undefined;
}

/**
 * Verifies a Promoted Firebase Admin (/users/{uid} with effective role === 'admin')
 * so promoted admins can sign straight into /admin with their saved name, @username, or email + password.
 */
export async function verifyRegisteredAdminCredentials(params: {
  identifier: string;
  password: string;
  ownerConfig?: OwnerConfig | null;
}): Promise<{
  account: RegisteredUserAccount | null;
  error?: string;
}> {
  const rawIdentifier = (params.identifier || '').trim();
  const rawPassword = (params.password || '').trim();
  if (!rawIdentifier || !rawPassword) {
    return { account: null };
  }

  try {
    const account = await resolveAccountByIdentifier(rawIdentifier);
    const liveCfg = params.ownerConfig || (await fetchGlobalOwnerConfigFromFirestore().catch(() => null));
    const override = liveCfg?.userRoles?.[account.uid];
    const effectiveRole: ManagedUserRole = override?.role || account.role || 'user';
    if (effectiveRole !== 'admin') {
      return { account: null };
    }

    const restriction = evaluateAccountRestriction({
      status: override?.status || account.status,
      banUntil: override ? (override.banUntil ?? null) : (account.banUntil ?? null),
      banReason: override?.banReason || account.banReason || '',
    });
    if (restriction.isBlocked) {
      return {
        account: null,
        error: restriction.message || 'Your admin account is currently restricted by the Owner.',
      };
    }

    const matchingTeamEntry = Array.isArray(liveCfg?.teamMembers)
      ? liveCfg.teamMembers.find(
          (m) => m.userId.trim().toLowerCase() === account.username.trim().toLowerCase()
        )
      : undefined;
    if (matchingTeamEntry && matchingTeamEntry.active === false) {
      return {
        account: null,
        error: 'Your admin account is currently paused by the Owner.',
      };
    }

    if (account.passwordHash) {
      const candidateHash = await hashCredential(account.username, rawPassword);
      const okDoc = constantTimeEqual(candidateHash, account.passwordHash);
      const okTeam = Boolean(
        matchingTeamEntry?.passwordHash &&
          constantTimeEqual(candidateHash, matchingTeamEntry.passwordHash)
      );
      if (!okDoc && !okTeam) {
        return { account: null };
      }
      return {
        account: {
          ...account,
          role: 'admin',
          status: 'active',
        },
      };
    }

    if (account.authProvider === 'google') {
      return {
        account: null,
        error: 'This Admin account uses Google Sign-In. Sign in on the main app first, then open Admin Studio.',
      };
    }

    return { account: null };
  } catch {
    return { account: null };
  }
}

/**
 * Unified Admin Creation:
 * Creates a Team Admin inside config/global.ownerConfig.teamMembers AND syncs a real Firebase
 * Firestore /users/{uid} + /usernames/{username} account with role='admin' so the new Admin
 * immediately appears across Team Access, Users & Roles, /user, and Direct Chat.
 */
export async function createTeamAdminAccountInFirestore(params: {
  name: string;
  userId: string;
  password: string;
  email?: string;
  ownerConfig: OwnerConfig;
  onSaveOwnerConfig: (cfg: OwnerConfig) => Promise<boolean | void> | void;
}): Promise<{
  ok: boolean;
  error?: string;
  teamMember?: TeamMemberAccount;
  registeredAccount?: RegisteredUserAccount | null;
  syncedToUsersDir?: boolean;
}> {
  const { ownerConfig, onSaveOwnerConfig } = params;
  const rawLoginId = (params.userId || '').trim().toLowerCase().replace(/^@+/, '').replace(/\s+/g, '');
  const cleanPass = (params.password || '').trim();
  const rawName = sanitizeDisplayText(params.name || '', 60).replace(/\s+/g, ' ');

  if (!rawLoginId || !cleanPass) {
    return { ok: false, error: 'Both Login ID and Password are required.' };
  }

  const strength = validateStrongPassword(cleanPass);
  if (!strength.valid) {
    return {
      ok: false,
      error: strength.reason || 'Admin password must be at least 4 digits/characters.',
    };
  }

  const ownerIdCheck = (ownerConfig.ownerId || 'owner').trim().toLowerCase();
  if (rawLoginId === ownerIdCheck || rawLoginId === 'owner' || rawLoginId === 'admin') {
    return { ok: false, error: 'This ID is reserved for the Owner. Choose a unique Admin Login ID.' };
  }

  const existingTeam = Array.isArray(ownerConfig.teamMembers) ? ownerConfig.teamMembers : [];
  if (existingTeam.some((m) => m.userId.trim().toLowerCase() === rawLoginId)) {
    return { ok: false, error: 'An admin with this Login ID already exists.' };
  }

  const now = Date.now();
  // Normalize a Firestore-valid username ([a-z0-9_], 3..24 chars)
  const fsUsernameBase = normalizeUsername(rawLoginId);
  const fsUsername =
    fsUsernameBase.length >= 3
      ? fsUsernameBase.slice(0, 24)
      : `${fsUsernameBase || 'adm'}_adm`.slice(0, 24);
  const cleanDisplayName =
    rawName.length >= 3 ? rawName : `${rawName || fsUsername}_adm`.slice(0, 60);

  const cleanEmailInput = (params.email || '').trim().toLowerCase();
  const resolvedEmail = isValidEmailAddress(cleanEmailInput)
    ? cleanEmailInput
    : `${fsUsername}@admin.studyverse.app`;

  // Hash credential using rawLoginId (and also match fsUsername if identical)
  const passwordHash = await hashCredential(rawLoginId, cleanPass);
  const fsPasswordHash =
    fsUsername === rawLoginId ? passwordHash : await hashCredential(fsUsername, cleanPass);

  // Check if a Firestore user already owns this username so we link & promote cleanly instead of conflicting
  let existingUidForUsername: string | null = null;
  try {
    const unameSnap = await getDocFromServer(doc(db, 'usernames', fsUsername)).catch(() =>
      getDoc(doc(db, 'usernames', fsUsername))
    );
    if (unameSnap.exists()) {
      const uData = unameSnap.data() as { uid?: string };
      if (uData?.uid) {
        existingUidForUsername = uData.uid;
      }
    }
  } catch {
    // continue with fresh team UID
  }

  const newUid =
    existingUidForUsername ||
    `team_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

  const newTeamMember: TeamMemberAccount = {
    id: newUid,
    userId: rawLoginId,
    passwordHash,
    name: cleanDisplayName,
    active: true,
    createdAt: now,
  };

  const existingRolesMap = sanitizeUserRolesMap(ownerConfig.userRoles) || {};
  const nextRolesMap = {
    ...existingRolesMap,
    [newUid]: {
      role: 'admin' as ManagedUserRole,
      status: 'active' as AccountStatus,
      banUntil: null,
      banReason: '',
      updatedAt: now,
    },
  };

  const nextOwnerConfig = sanitizeOwnerConfigForPublicSync({
    ...ownerConfig,
    teamMembers: [...existingTeam, newTeamMember],
    userRoles: nextRolesMap,
  });

  // 1. Save config/global FIRST (authorizes relational /users/{uid} role='admin' update + updates teamMembers immediately)
  const configSaved = await Promise.resolve(onSaveOwnerConfig(nextOwnerConfig));
  if (configSaved === false) {
    return {
      ok: false,
      error: getLastGlobalConfigWriteError() || 'Could not save Admin to Firebase config. Check network & retry.',
    };
  }

  // 2. Sync to Firebase Firestore /users/{uid} + /usernames/{username} so /user & Users & Roles stream it live
  let registeredAccount: RegisteredUserAccount | null = null;
  let syncedToUsersDir = false;

  try {
    if (existingUidForUsername) {
      // Promote existing Firestore user doc to role='admin'
      await safeFirestoreWrite(
        () =>
          updateDoc(doc(db, 'users', existingUidForUsername!), {
            role: 'admin',
            status: 'active',
            banUntil: null,
            banReason: '',
            updatedAt: now,
          }),
        `users/${existingUidForUsername}`,
        OperationType.UPDATE
      );
      const userSnap = await getDocFromServer(doc(db, 'users', existingUidForUsername)).catch(() =>
        getDoc(doc(db, 'users', existingUidForUsername!))
      );
      if (userSnap.exists()) {
        registeredAccount = {
          ...mapDocToRegisteredUserAccount(existingUidForUsername, userSnap.data() as Record<string, any>),
          role: 'admin',
          status: 'active',
          banUntil: null,
          banReason: '',
        };
        syncedToUsersDir = true;
      }
    } else if (validateUsernameFormat(fsUsername).valid) {
      // Create new Firestore user doc (starts with role='user' per security rule, then immediately promoted to 'admin')
      const baseAccount: RegisteredUserAccount = {
        uid: newUid,
        username: fsUsername,
        email: resolvedEmail,
        displayName: cleanDisplayName,
        avatarUrl: '',
        role: 'user',
        status: 'active',
        banUntil: null,
        banReason: '',
        passwordHash: fsPasswordHash,
        authProvider: 'firestore',
        createdAt: now,
        updatedAt: now,
      };

      await runTransaction(db, async (tx) => {
        const unameRef = doc(db, 'usernames', fsUsername);
        const uRef = doc(db, 'users', newUid);
        const unameSnap = await tx.get(unameRef);
        if (unameSnap.exists()) {
          throw new Error('USERNAME_TAKEN');
        }
        tx.set(unameRef, {
          username: fsUsername,
          uid: newUid,
          email: resolvedEmail,
          createdAt: now,
        });
        tx.set(uRef, baseAccount);
      });

      // Immediately promote /users/{newUid} to role='admin' (authorized by config/global.ownerConfig.userRoles[newUid])
      await safeFirestoreWrite(
        () =>
          updateDoc(doc(db, 'users', newUid), {
            role: 'admin',
            status: 'active',
            banUntil: null,
            banReason: '',
            updatedAt: now + 1,
          }),
        `users/${newUid}`,
        OperationType.UPDATE
      );

      registeredAccount = {
        ...baseAccount,
        role: 'admin',
        updatedAt: now + 1,
      };
      syncedToUsersDir = true;
    }
  } catch (err) {
    console.warn('Team admin Firestore /users mirror deferred (teamMembers still synced):', err);
  }

  // 3. Optimistically broadcast to live /users subscribers so /user & Users & Roles reflect immediately
  if (registeredAccount) {
    const channel = sharedChannels.get(REGISTERED_USERS_CHANNEL_KEY) as
      | SharedChannelEntry<RegisteredUserAccount[]>
      | undefined;
    if (channel?.hasValue && Array.isArray(channel.lastValue)) {
      broadcastRegisteredUsersCache([
        registeredAccount,
        ...channel.lastValue.filter((item) => item.uid !== registeredAccount!.uid),
      ]);
    }
  }

  return {
    ok: true,
    teamMember: newTeamMember,
    registeredAccount,
    syncedToUsersDir,
  };
}

/**
 * Toggles a Team Admin's active/paused state across BOTH ownerConfig.teamMembers AND /users/{uid}.
 */
export async function toggleTeamMemberActiveInFirestore(params: {
  member: TeamMemberAccount;
  ownerConfig: OwnerConfig;
  onSaveOwnerConfig: (cfg: OwnerConfig) => Promise<boolean | void> | void;
}): Promise<boolean> {
  const { member, ownerConfig, onSaveOwnerConfig } = params;
  const now = Date.now();
  const nextActive = member.active === false;
  const nextStatus: AccountStatus = nextActive ? 'active' : 'disabled';

  const existingTeam = Array.isArray(ownerConfig.teamMembers) ? ownerConfig.teamMembers : [];
  const nextTeam = existingTeam.map((m) =>
    m.id === member.id ? { ...m, active: nextActive } : m
  );

  const existingRoles = sanitizeUserRolesMap(ownerConfig.userRoles) || {};
  const nextRoles = {
    ...existingRoles,
    ...(existingRoles[member.id]
      ? {
          [member.id]: {
            ...existingRoles[member.id],
            role: 'admin' as ManagedUserRole,
            status: nextStatus,
            banUntil: null,
            banReason: nextActive ? '' : 'Paused by Owner',
            updatedAt: now,
          },
        }
      : {}),
  };

  const nextOwnerConfig = sanitizeOwnerConfigForPublicSync({
    ...ownerConfig,
    teamMembers: nextTeam,
    userRoles: nextRoles,
  });

  const configOk = await Promise.resolve(onSaveOwnerConfig(nextOwnerConfig));
  if (configOk === false) return false;

  if (existingRoles[member.id]) {
    await safeFirestoreWrite(
      () =>
        updateDoc(doc(db, 'users', member.id), {
          role: 'admin',
          status: nextStatus,
          banUntil: null,
          banReason: nextActive ? '' : 'Paused by Owner',
          updatedAt: now,
        }),
      `users/${member.id}`,
      OperationType.UPDATE
    ).catch(() => false);
  }
  return true;
}

/**
 * Removes a Team Admin from ownerConfig.teamMembers AND cleans up their /users/{uid} record if created as a team admin.
 */
export async function deleteTeamMemberInFirestore(params: {
  member: TeamMemberAccount;
  ownerConfig: OwnerConfig;
  onSaveOwnerConfig: (cfg: OwnerConfig) => Promise<boolean | void> | void;
}): Promise<boolean> {
  const { member, ownerConfig, onSaveOwnerConfig } = params;
  const now = Date.now();
  const existingTeam = Array.isArray(ownerConfig.teamMembers) ? ownerConfig.teamMembers : [];
  const nextTeam = existingTeam.filter((m) => m.id !== member.id);

  const existingRoles = sanitizeUserRolesMap(ownerConfig.userRoles) || {};
  const isDedicatedTeamDoc = member.id.startsWith('team_') && Boolean(existingRoles[member.id]);
  const nextRoles = { ...existingRoles };
  if (isDedicatedTeamDoc) {
    nextRoles[member.id] = {
      role: 'user',
      status: 'removed',
      banUntil: null,
      banReason: 'Removed by Owner',
      updatedAt: now,
    };
  } else if (existingRoles[member.id]) {
    // Was a regular registered user linked into teamMembers — demote to normal user instead of deleting their account
    nextRoles[member.id] = {
      ...existingRoles[member.id],
      role: 'user',
      updatedAt: now,
    };
  }

  const nextOwnerConfig = sanitizeOwnerConfigForPublicSync({
    ...ownerConfig,
    teamMembers: nextTeam,
    userRoles: nextRoles,
  });

  const configOk = await Promise.resolve(onSaveOwnerConfig(nextOwnerConfig));
  if (configOk === false) return false;

  if (isDedicatedTeamDoc) {
    await safeFirestoreWrite(
      () => deleteDoc(doc(db, 'users', member.id)),
      `users/${member.id}`,
      OperationType.DELETE
    ).catch(() => false);

    const fsUsername = normalizeUsername(member.userId);
    if (fsUsername && /^[a-z0-9_]{3,24}$/.test(fsUsername)) {
      await safeFirestoreWrite(
        () => deleteDoc(doc(db, 'usernames', fsUsername)),
        `usernames/${fsUsername}`,
        OperationType.DELETE
      ).catch(() => false);
    }

    const channel = sharedChannels.get(REGISTERED_USERS_CHANNEL_KEY) as
      | SharedChannelEntry<RegisteredUserAccount[]>
      | undefined;
    if (channel?.hasValue && Array.isArray(channel.lastValue)) {
      broadcastRegisteredUsersCache(channel.lastValue.filter((u) => u.uid !== member.id));
    }
  } else if (existingRoles[member.id]) {
    await safeFirestoreWrite(
      () =>
        updateDoc(doc(db, 'users', member.id), {
          role: 'user',
          status: existingRoles[member.id].status || 'active',
          banUntil: existingRoles[member.id].banUntil ?? null,
          banReason: existingRoles[member.id].banReason || '',
          updatedAt: now,
        }),
      `users/${member.id}`,
      OperationType.UPDATE
    ).catch(() => false);
  }

  return true;
}

export function computeEffectiveAppRole(params: {
  superProfile?: SuperProfileState | null;
  teamChatAccess?: TeamChatAccessState | null;
  userDoc?: RegisteredUserAccount | null;
  ownerConfig?: OwnerConfig | null;
  authUid?: string | null;
  now?: number;
}): {
  role: AppRole;
  isDisabled: boolean;
  isRemoved: boolean;
  banUntil: number | null;
  restrictionMessage: string;
} {
  const { superProfile, teamChatAccess, userDoc, ownerConfig, authUid, now } = params;
  if (superProfile?.activated) {
    return {
      role: 'owner',
      isDisabled: false,
      isRemoved: false,
      banUntil: null,
      restrictionMessage: '',
    };
  }

  const effectiveUid = userDoc?.uid || authUid || '';
  const override = effectiveUid ? ownerConfig?.userRoles?.[effectiveUid] : undefined;

  if (override || userDoc) {
    const restriction = evaluateAccountRestriction({
      status: override?.status || userDoc?.status || 'active',
      banUntil: override ? (override.banUntil ?? null) : (userDoc?.banUntil ?? null),
      banReason: override?.banReason || userDoc?.banReason || '',
      now,
    });
    if (restriction.isBlocked) {
      return {
        role: 'user',
        isDisabled: true,
        isRemoved: restriction.isRemoved,
        banUntil: restriction.banUntil,
        restrictionMessage: restriction.message,
      };
    }

    const baseRole: ManagedUserRole = override?.role || userDoc?.role || 'user';
    if (teamChatAccess?.activated && baseRole === 'user') {
      return {
        role: 'admin',
        isDisabled: false,
        isRemoved: false,
        banUntil: null,
        restrictionMessage: '',
      };
    }
    return {
      role: baseRole,
      isDisabled: false,
      isRemoved: false,
      banUntil: null,
      restrictionMessage: '',
    };
  }

  if (teamChatAccess?.activated) {
    return {
      role: 'admin',
      isDisabled: false,
      isRemoved: false,
      banUntil: null,
      restrictionMessage: '',
    };
  }

  return {
    role: 'user',
    isDisabled: false,
    isRemoved: false,
    banUntil: null,
    restrictionMessage: '',
  };
}

