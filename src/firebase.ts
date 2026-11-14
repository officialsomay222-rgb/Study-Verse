import { initializeApp, getApps } from 'firebase/app';
import {
  initializeFirestore,
  getFirestore,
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
  deleteField,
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
  if (isTransientOfflineError(error) || isTargetIdExistsError(error)) {
    console.warn('Firestore transient stream state:', JSON.stringify(errInfo));
    return errInfo;
  }
  console.error('Firestore Error:', JSON.stringify(errInfo));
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
  try {
    const configRef = doc(db, 'config', 'global');
    const safeOwnerConfig = sanitizeOwnerConfigForPublicSync(ownerConfig || {});
    await setDoc(
      configRef,
      {
        ownerConfig: safeOwnerConfig,
        modules,
        updatedAt,
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'config/global');
    return false;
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
    const res = await fetch('/api/chat-users/register', {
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

/**
 * Registers or updates a user's profile in BOTH /chat_users/{userId} and /api/chat-users/register
 * Requires a valid real display name (> 2 letters) and marks sync epoch completed once persisted.
 */
export async function syncChatUserProfile(user: UserConfig): Promise<boolean> {
  const cleanName = sanitizeDisplayText(user.name || '', 60).replace(/\s+/g, ' ');
  if (!isValidRealDisplayName(cleanName) || user.isFirstTime) return false;

  const userId = getOrCreateDeviceUserId(user.userId);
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

    // 2. Write to Cloud Firestore using in-memory cache first to avoid competing getDoc reads
    let firestoreOk = false;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const userRef = doc(db, 'chat_users', userId);
        const cachedUser = knownChatUsersCache.get(userId);
        const createdAt =
          cachedUser && typeof cachedUser.createdAt === 'number' && cachedUser.createdAt > 0
            ? cachedUser.createdAt
            : localCreatedAt;

        const mergedProfile: Partial<ChatUserProfile> = {
          ...(cachedUser || {}),
          userId,
          name: cleanName,
          avatarUrl: safeAvatar,
          hasSetName: true,
          createdAt,
          updatedAt: now,
        };
        knownChatUsersCache.set(userId, mapDocToChatUserProfile(userId, mergedProfile));

        await setDoc(
          userRef,
          {
            userId,
            name: cleanName,
            avatarUrl: safeAvatar,
            hasSetName: true,
            createdAt,
            updatedAt: now,
          },
          { merge: true }
        );
        firestoreOk = true;
        break;
      } catch (err) {
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 600));
        } else {
          handleFirestoreError(err, OperationType.WRITE, path);
        }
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
 * Uses in-memory cache first to avoid redundant `getDoc` reads before `setDoc`.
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
  if (!params.hasSetName || !isValidRealDisplayName(params.fallbackName)) {
    return false;
  }
  const cleanId = getOrCreateDeviceUserId(params.userId);
  const path = `chat_users/${cleanId}`;
  const now = Date.now();
  const safeFallbackName = sanitizeDisplayText(params.fallbackName, 60);
  if (!isValidRealDisplayName(safeFallbackName)) return false;
  const safeAvatar = sanitizeAvatarForChat(params.avatarUrl);

  try {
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

    await setDoc(userRef, payload, { merge: true });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return false;
  }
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
 * Real-time subscription for Admin Super Profile Inbox: receives EVERY signed-up user in the app
 * Note: Intentionally avoids Firestore orderBy() so no user doc is ever excluded due to missing index/field.
 */
export function subscribeToAllChatUsers(
  onData: (users: ChatUserProfile[]) => void,
  onError?: (err: unknown) => void
) {
  const path = 'chat_users';
  return subscribeSharedChannel<ChatUserProfile[]>(
    'list:chat_users',
    OperationType.LIST,
    path,
    (emitData, emitError) => {
      const q = query(collection(db, 'chat_users'), limit(500));
      return onSnapshot(
        q,
        (snapshot) => {
          const list: ChatUserProfile[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data() as Partial<ChatUserProfile>;
            const uid = data?.userId || docSnap.id;
            if (uid) {
              const profile = mapDocToChatUserProfile(uid, data);
              knownChatUsersCache.set(uid, profile);
              if (!isUnnamedOrBotVisitor(profile)) {
                list.push(profile);
              }
            }
          });
          emitData(sortChatUsers(list));
        },
        emitError
      );
    },
    onData,
    onError
  );
}

/**
 * Fetches all registered users from Firestore /chat_users without colliding with active `list:chat_users` Watch target
 */
export async function fetchAllChatUsersFromServer(): Promise<ChatUserProfile[]> {
  const activeChannel = sharedChannels.get('list:chat_users') as
    | SharedChannelEntry<ChatUserProfile[]>
    | undefined;
  if (activeChannel?.hasValue && Array.isArray(activeChannel.lastValue)) {
    return activeChannel.lastValue;
  }

  const path = 'chat_users';
  try {
    const snap = await getDocs(query(collection(db, 'chat_users'), limit(500)));
    const list: ChatUserProfile[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as Partial<ChatUserProfile>;
      const uid = data?.userId || docSnap.id;
      if (uid) {
        const profile = mapDocToChatUserProfile(uid, data);
        knownChatUsersCache.set(uid, profile);
        if (!isUnnamedOrBotVisitor(profile)) {
          list.push(profile);
        }
      }
    });
    return sortChatUsers(list);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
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
    const res = await fetch('/api/chat-users', {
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
      lastMessageText: prev.lastMessageText || u.lastMessageText,
      lastMessageAt: prev.lastMessageAt || u.lastMessageAt,
      lastMessageSenderRole: prev.lastMessageSenderRole || u.lastMessageSenderRole,
      unreadByAdmin:
        typeof prev.unreadByAdmin === 'number' ? prev.unreadByAdmin : u.unreadByAdmin,
      unreadByUser:
        typeof prev.unreadByUser === 'number' ? prev.unreadByUser : u.unreadByUser,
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
      pinnedByAdmin:
        typeof prev.pinnedByAdmin === 'boolean' ? prev.pinnedByAdmin : u.pinnedByAdmin,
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
    Array.from(byId.values()).filter((u) => !isUnnamedOrBotVisitor(u))
  );
}

/**
 * Lazily backfills any server-registered members missing in Firestore so all Admin sessions see them
 */
export async function backfillMissingUsersToFirestore(
  serverUsers: ChatUserProfile[],
  existingFirestoreIds: Set<string>
): Promise<void> {
  const missing = serverUsers
    .filter(
      (u) =>
        u.userId &&
        !existingFirestoreIds.has(u.userId) &&
        !knownChatUsersCache.has(u.userId) &&
        !isUnnamedOrBotVisitor(u)
    )
    .slice(0, 20);
  if (missing.length === 0) return;

  for (const u of missing) {
    try {
      const ref = doc(db, 'chat_users', u.userId);
      const now = Date.now();
      const payload = {
        userId: u.userId,
        name: sanitizeDisplayText(u.name, 60) || `Account ${u.userId.slice(-4)}`,
        avatarUrl: sanitizeAvatarForChat(u.avatarUrl),
        hasSetName: true,
        createdAt: u.createdAt > 0 ? u.createdAt : now,
        updatedAt: u.updatedAt > 0 ? u.updatedAt : now,
      };
      knownChatUsersCache.set(u.userId, mapDocToChatUserProfile(u.userId, payload));
      await setDoc(ref, payload, { merge: true });
    } catch {
      // ignore individual backfill error cleanly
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
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(cleanId)) {
    return null;
  }

  const cached = knownChatUsersCache.get(cleanId);
  if (cached) {
    return cached;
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
    await setDoc(ref, newProfile, { merge: true });
    return newProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return null;
  }
}

/**
 * Real-time subscription for a regular user's own chat inbox summary (unread badge, last reply)
 */
export function subscribeToUserChatStatus(
  userId: string,
  onData: (profile: ChatUserProfile | null) => void,
  onError?: (err: unknown) => void
) {
  const path = `chat_users/${userId}`;
  return subscribeSharedChannel<ChatUserProfile | null>(
    `doc:${path}`,
    OperationType.GET,
    path,
    (emitData, emitError) =>
      onSnapshot(
        doc(db, 'chat_users', userId),
        (snapshot) => {
          if (snapshot.exists()) {
            const profile = mapDocToChatUserProfile(
              userId,
              snapshot.data() as Partial<ChatUserProfile>
            );
            knownChatUsersCache.set(userId, profile);
            emitData(profile);
          } else {
            emitData(null);
          }
        },
        emitError
      ),
    onData,
    onError
  );
}

// Fast 0ms in-memory + localStorage cache for Direct Chat messages per chatId
const CHAT_MSGS_STORAGE_PREFIX = 'studyverse_chat_msgs_v2_';
const chatMessagesMemoryCache = new Map<string, ChatMessage[]>();
const chatMessagesLoadedSet = new Set<string>();

function persistChatMessagesToStorage(chatId: string, msgs: ChatMessage[]): void {
  chatMessagesMemoryCache.set(chatId, msgs);
  try {
    // Store latest 40 messages in localStorage (strip large >90KB data: URLs in localStorage copy to stay well under quota)
    const compact = msgs.slice(-40).map((m) => {
      if (m.mediaUrl && m.mediaUrl.length > 90_000) {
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
 * Real-time subscription to 1-on-1 messages for a specific chatId (= user's userId)
 * Hydrates in 0ms from memory/localStorage and uses `limitToLast(80)` for fast loading.
 */
export function subscribeToChatMessages(
  chatId: string,
  onData: (messages: ChatMessage[]) => void,
  onError?: (err: unknown) => void
) {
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
      const q = query(
        collection(db, 'chats', chatId, 'messages'),
        orderBy('createdAt', 'asc'),
        limitToLast(80)
      );
      return onSnapshot(
        q,
        (snapshot) => {
          const prevMem = chatMessagesMemoryCache.get(chatId) || [];
          const prevInlineMap = new Map<string, string>();
          for (const pm of prevMem) {
            if (pm.id && pm.mediaUrl) {
              prevInlineMap.set(pm.id, pm.mediaUrl);
            }
          }

          const msgs: ChatMessage[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data() as ChatMessage;
            if (data && data.id && (data.text || data.mediaId)) {
              if (!data.mediaUrl && prevInlineMap.has(data.id)) {
                data.mediaUrl = prevInlineMap.get(data.id);
              }
              msgs.push(data);
            }
          });
          chatMessagesLoadedSet.add(chatId);
          persistChatMessagesToStorage(chatId, msgs);
          emitData(msgs);
        },
        emitError
      );
    },
    onData,
    onError
  );
}

/**
 * Sends a real-time message in /chats/{chatId}/messages and updates /chat_users/{chatId}
 * Uses optimistic UI echo (< 5ms) and parallel single-round-trip writes for instant speed.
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
  const media = params.mediaAttachment;
  const defaultMediaLabel = media
    ? media.mediaType === 'image'
      ? '📷 Photo'
      : media.mediaType === 'video'
      ? '🎬 Video'
      : media.mediaType === 'audio'
      ? '🎵 Audio'
      : `📎 ${media.mediaName || 'File'}`
    : '';
  const cleanText = (params.text.trim() || defaultMediaLabel).slice(0, 2000);
  if (!cleanText) return false;

  const now = Date.now();
  const messageId = `m_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const msgPath = `chats/${params.chatId}/messages/${messageId}`;
  const userPath = `chat_users/${params.chatId}`;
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
    msgPayload.mediaType = media.mediaType;
    msgPayload.mediaName = (media.mediaName || 'attachment').slice(0, 160);
    msgPayload.mediaMimeType = (
      media.mediaMimeType || 'application/octet-stream'
    ).slice(0, 100);
    msgPayload.mediaSize = Math.max(
      0,
      Math.min(25_000_000, Math.round(media.mediaSize || 0))
    );
    if (
      typeof media.mediaUrl === 'string' &&
      media.mediaUrl.length > 0 &&
      media.mediaUrl.length <= 700_000
    ) {
      msgPayload.mediaUrl = media.mediaUrl;
    }
  }

  // 1. Optimistic local echo so the message bubble appears in < 5ms!
  const previousMsgs = getCachedChatMessagesSync(params.chatId);
  if (!previousMsgs.some((m) => m.id === messageId)) {
    broadcastChatMessagesToSubscribers(params.chatId, [...previousMsgs, msgPayload]);
  }

  try {
    const userRef = doc(db, 'chat_users', params.chatId);
    const existingData = knownChatUsersCache.get(params.chatId);

    const previewSummary =
      media && params.text.trim()
        ? `${defaultMediaLabel} · ${params.text.trim()}`.slice(0, 2000)
        : cleanText;

    const userUpdatePayload: Record<string, any> = {
      userId: params.chatId,
      updatedAt: now,
      lastMessageText: previewSummary,
      lastMessageAt: now,
      lastMessageSenderRole: params.senderRole,
    };

    if (!existingData) {
      const rawFallbackName = (
        params.userFallbackProfile?.name || safeSenderName
      )
        .trim()
        .slice(0, 60);
      userUpdatePayload.name = isValidRealDisplayName(rawFallbackName)
        ? rawFallbackName
        : `Account ${params.chatId.slice(-5)}`;
      userUpdatePayload.avatarUrl =
        typeof params.userFallbackProfile?.avatarUrl === 'string' &&
        params.userFallbackProfile.avatarUrl.length <= 340000
          ? params.userFallbackProfile.avatarUrl
          : '';
      userUpdatePayload.hasSetName = true;
      userUpdatePayload.createdAt = params.userFallbackProfile?.createdAt || now;
      userUpdatePayload.unreadByAdmin = params.senderRole === 'user' ? 1 : 0;
      userUpdatePayload.unreadByUser = params.senderRole === 'admin' ? 1 : 0;
      if (params.senderRole === 'admin') {
        userUpdatePayload.adminLastReadAt = now;
      } else {
        userUpdatePayload.userLastReadAt = now;
      }
    } else {
      if (typeof existingData.createdAt !== 'number' || existingData.createdAt <= 0) {
        userUpdatePayload.createdAt = params.userFallbackProfile?.createdAt || now;
      }
      if (typeof existingData.avatarUrl !== 'string') {
        userUpdatePayload.avatarUrl = '';
      }
      if (!isValidRealDisplayName(String(existingData.name || ''))) {
        const candidateName = (
          params.userFallbackProfile?.name || safeSenderName
        )
          .trim()
          .slice(0, 60);
        userUpdatePayload.name = isValidRealDisplayName(candidateName)
          ? candidateName
          : `Account ${params.chatId.slice(-5)}`;
      }
      if (params.senderRole === 'user') {
        const prevAdminUnread =
          typeof existingData.unreadByAdmin === 'number' && existingData.unreadByAdmin >= 0
            ? existingData.unreadByAdmin
            : 0;
        userUpdatePayload.unreadByAdmin = Math.min(9999, prevAdminUnread + 1);
        userUpdatePayload.unreadByUser = 0;
        userUpdatePayload.userLastReadAt = now;
      } else {
        const prevUserUnread =
          typeof existingData.unreadByUser === 'number' && existingData.unreadByUser >= 0
            ? existingData.unreadByUser
            : 0;
        userUpdatePayload.unreadByUser = Math.min(9999, prevUserUnread + 1);
        userUpdatePayload.unreadByAdmin = 0;
        userUpdatePayload.adminLastReadAt = now;
      }
    }

    knownChatUsersCache.set(
      params.chatId,
      mapDocToChatUserProfile(params.chatId, {
        ...(existingData || {}),
        ...userUpdatePayload,
      })
    );

    // 2. Commit message document and user inbox metadata in parallel (single network RTT!)
    await Promise.all([
      setDoc(doc(db, 'chats', params.chatId, 'messages', messageId), msgPayload),
      setDoc(userRef, userUpdatePayload, { merge: true }),
    ]);

    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${msgPath} / ${userPath}`);
    return false;
  }
}

/**
 * Resets unread count & advances peer read watermark ONLY when needed (zero extra Firestore reads!)
 */
export async function markDirectChatAsRead(
  chatId: string,
  readerRole: 'user' | 'admin',
  latestPeerMessageAt?: number
): Promise<void> {
  const path = `chat_users/${chatId}`;
  try {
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
      if (cached) {
        knownChatUsersCache.set(chatId, {
          ...cached,
          unreadByAdmin: 0,
          adminLastReadAt: nextRead,
        });
      }
      await setDoc(
        doc(db, 'chat_users', chatId),
        {
          unreadByAdmin: 0,
          adminLastReadAt: nextRead,
        },
        { merge: true }
      );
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
      if (cached) {
        knownChatUsersCache.set(chatId, {
          ...cached,
          unreadByUser: 0,
          userLastReadAt: nextRead,
        });
      }
      await setDoc(
        doc(db, 'chat_users', chatId),
        {
          unreadByUser: 0,
          userLastReadAt: nextRead,
        },
        { merge: true }
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

/**
 * Owner/Admin: Pin or Unpin a chat to keep it at the top of the inbox
 */
export async function togglePinChatUser(
  chatId: string,
  pinned: boolean
): Promise<boolean> {
  const path = `chat_users/${chatId}`;
  try {
    const userRef = doc(db, 'chat_users', chatId);
    await setDoc(
      userRef,
      {
        pinnedByAdmin: pinned,
        pinnedAt: pinned ? Date.now() : 0,
        updatedAt: Date.now(),
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    return false;
  }
}

/**
 * Owner/Admin: Set or clear a custom chat wallpaper for a specific user thread
 */
export async function updateChatUserWallpaper(
  chatId: string,
  wallpaperUrl: string,
  fallbackProfile?: { name?: string; avatarUrl?: string; createdAt?: number }
): Promise<boolean> {
  const cleanId = (chatId || '').trim();
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(cleanId)) return false;
  const cleanWall = (wallpaperUrl || '').trim().slice(0, 340_000);
  const path = `chat_users/${cleanId}`;
  const now = Date.now();

  try {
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
      knownChatUsersCache.set(cleanId, mapDocToChatUserProfile(cleanId, payload));
      await setDoc(userRef, payload, { merge: true });
    } else {
      knownChatUsersCache.set(cleanId, {
        ...existing,
        wallpaperUrl: cleanWall,
        updatedAt: now,
      });
      await setDoc(
        userRef,
        {
          wallpaperUrl: cleanWall,
          updatedAt: now,
        },
        { merge: true }
      );
    }
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    return false;
  }
}

/**
 * Deletes a chat thread's messages:
 * - 'sender_clear': Clears all messages for the sender while preserving their user profile
 * - 'admin_delete': Deletes all messages + removes the chat thread from Firestore & server registry
 */
export async function deleteChatHistory(params: {
  chatId: string;
  mode: 'sender_clear' | 'admin_delete';
  ownerToken?: string;
}): Promise<boolean> {
  const { chatId, mode, ownerToken } = params;
  const msgCollPath = `chats/${chatId}/messages`;
  const userPath = `chat_users/${chatId}`;

  try {
    // 1. Delete all message documents in /chats/{chatId}/messages and media_chunks
    const [snap, chunksSnap] = await Promise.all([
      getDocs(collection(db, 'chats', chatId, 'messages')),
      getDocs(collection(db, 'chats', chatId, 'media_chunks')).catch(() => null),
    ]);
    const allRefsToDelete = [
      ...(snap && !snap.empty ? snap.docs.map((d) => d.ref) : []),
      ...(chunksSnap && !chunksSnap.empty ? chunksSnap.docs.map((d) => d.ref) : []),
    ];
    for (let i = 0; i < allRefsToDelete.length; i += 25) {
      const chunk = allRefsToDelete.slice(i, i + 25);
      await Promise.all(chunk.map((ref) => deleteDoc(ref).catch(() => {})));
    }

    // 2. Update or delete /chat_users/{chatId}
    const userRef = doc(db, 'chat_users', chatId);
    if (mode === 'admin_delete') {
      await deleteDoc(userRef);
      if (ownerToken) {
        try {
          await fetch(`/api/chat-users/${encodeURIComponent(chatId)}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${ownerToken}` },
          });
        } catch {
          // ignore server backup delete failure if offline
        }
      }
    } else {
      const existing = await getDoc(userRef);
      if (existing.exists()) {
        await updateDoc(userRef, {
          lastMessageText: deleteField(),
          lastMessageAt: deleteField(),
          lastMessageSenderRole: deleteField(),
          unreadByAdmin: 0,
          unreadByUser: 0,
          adminLastReadAt: 0,
          userLastReadAt: 0,
          updatedAt: Date.now(),
        });
      }
    }

    await Promise.all([
      deleteChatMediaFromIndexedDB(chatId),
      fetch(`/api/chat-media/by-chat/${encodeURIComponent(chatId)}`, {
        method: 'DELETE',
      }).catch(() => {}),
    ]);

    chatMessagesMemoryCache.delete(chatId);
    try {
      localStorage.removeItem(`${CHAT_MSGS_STORAGE_PREFIX}${chatId}`);
    } catch {
      // ignore
    }

    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${msgCollPath} / ${userPath}`);
    return false;
  }
}

const purgedVisitorIdsThisSession = new Set<string>();

/**
 * Automatically deletes old unnamed `Visitor xxxx` / `hasSetName: false` / zero-message Linux bot
 * entries from Cloud Firestore and server backup without colliding with active `list:chat_users` Watch target.
 */
export async function purgeUnnamedBotVisitors(params?: {
  ownerToken?: string;
  includeZeroMessageLinux?: boolean;
}): Promise<number> {
  let deletedCount = 0;
  try {
    let profiles: ChatUserProfile[] = [];
    if (knownChatUsersCache.size > 0) {
      profiles = Array.from(knownChatUsersCache.values());
    } else {
      const snap = await getDocs(query(collection(db, 'chat_users'), limit(500)));
      snap.forEach((docSnap) => {
        const data = docSnap.data() as Partial<ChatUserProfile>;
        const uid = data?.userId || docSnap.id;
        if (uid) {
          const p = mapDocToChatUserProfile(uid, data);
          knownChatUsersCache.set(uid, p);
          profiles.push(p);
        }
      });
    }

    const targets: string[] = [];
    for (const profile of profiles) {
      const uid = profile.userId;
      if (!uid || purgedVisitorIdsThisSession.has(uid) || profile.pinnedByAdmin) continue;

      const hasConversation = Boolean(
        (profile.lastMessageText && profile.lastMessageText.trim().length > 0) ||
          (profile.lastMessageAt && profile.lastMessageAt > 0)
      );
      const isUnnamed = isUnnamedOrBotVisitor(profile);
      const isZeroMsgLinuxBot =
        Boolean(params?.includeZeroMessageLinux) &&
        !hasConversation &&
        typeof profile.deviceLabel === 'string' &&
        /\bLinux\b/i.test(profile.deviceLabel);

      if (isUnnamed || isZeroMsgLinuxBot) {
        targets.push(uid);
      }
    }

    for (let i = 0; i < targets.length; i += 20) {
      const batchIds = targets.slice(i, i + 20);
      await Promise.all(
        batchIds.map(async (uid) => {
          purgedVisitorIdsThisSession.add(uid);
          knownChatUsersCache.delete(uid);
          try {
            await deleteDoc(doc(db, 'chat_users', uid));
            deletedCount++;
          } catch {
            // ignore individual delete errors cleanly
          }
        })
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'chat_users');
  }

  if (params?.ownerToken) {
    try {
      const res = await fetch('/api/chat-users/purge-unnamed', {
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
