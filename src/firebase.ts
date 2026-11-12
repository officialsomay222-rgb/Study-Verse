import { initializeApp, getApps } from 'firebase/app';
import {
  getFirestore,
  doc,
  collection,
  query,
  orderBy,
  limit,
  onSnapshot,
  setDoc,
  getDoc,
  getDocFromServer,
  getDocsFromServer,
  increment,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { ChatMessage, ChatUserProfile, UserConfig } from './types';
import { sanitizeOwnerConfigForPublicSync } from './utils/security';

// Initialize Firebase App safely (singleton)
export const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);

// Initialize Firestore targeting the configured multi-database ID
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId || undefined);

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
  console.error('Firestore Error:', JSON.stringify(errInfo));
  return errInfo;
}

/**
 * Validates live Firestore connectivity from server on boot
 */
export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'config', 'global'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration: client is offline.');
    }
    return false;
  }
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
  try {
    const configRef = doc(db, 'config', 'global');
    return onSnapshot(
      configRef,
      (snapshot) => {
        if (snapshot.exists()) {
          onData(snapshot.data());
        } else {
          onData(null);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, 'config/global');
        onError?.(err);
      }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'config/global');
    onError?.(err);
    return () => {};
  }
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

/**
 * Registers or updates a user's profile in /chat_users/{userId} whenever they sign up or edit their name/avatar
 */
export async function syncChatUserProfile(user: UserConfig): Promise<boolean> {
  const cleanName = (user.name || '').trim().slice(0, 60);
  if (!cleanName) return false;

  const userId = getOrCreateDeviceUserId(user.userId);
  const path = `chat_users/${userId}`;
  const now = Date.now();
  const safeAvatar =
    typeof user.avatarUrl === 'string' && user.avatarUrl.length <= 340000
      ? user.avatarUrl
      : '';

  try {
    const userRef = doc(db, 'chat_users', userId);
    const existing = await getDoc(userRef);
    const createdAt =
      existing.exists() && typeof existing.data().createdAt === 'number'
        ? existing.data().createdAt
        : user.createdAt || now;

    await setDoc(
      userRef,
      {
        userId,
        name: cleanName,
        avatarUrl: safeAvatar,
        createdAt,
        updatedAt: now,
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return false;
  }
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
  try {
    const q = query(collection(db, 'chat_users'), limit(500));
    return onSnapshot(
      q,
      (snapshot) => {
        const list: ChatUserProfile[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Partial<ChatUserProfile>;
          const uid = data?.userId || docSnap.id;
          if (uid) {
            list.push({
              userId: uid,
              name: (data?.name || `User ${uid.slice(-4)}`).trim(),
              avatarUrl: data?.avatarUrl || '',
              createdAt: data?.createdAt || Date.now(),
              updatedAt: data?.updatedAt || data?.createdAt || Date.now(),
              lastMessageText: data?.lastMessageText,
              lastMessageAt: data?.lastMessageAt,
              lastMessageSenderRole: data?.lastMessageSenderRole,
              unreadByAdmin: data?.unreadByAdmin || 0,
              unreadByUser: data?.unreadByUser || 0,
            });
          }
        });
        list.sort(
          (a, b) =>
            (b.lastMessageAt || b.updatedAt || b.createdAt || 0) -
            (a.lastMessageAt || a.updatedAt || a.createdAt || 0)
        );
        onData(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
        onError?.(err);
      }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    onError?.(err);
    return () => {};
  }
}

/**
 * Forces a fresh server fetch of all registered users from Firestore /chat_users
 */
export async function fetchAllChatUsersFromServer(): Promise<ChatUserProfile[]> {
  const path = 'chat_users';
  try {
    const snap = await getDocsFromServer(query(collection(db, 'chat_users'), limit(500)));
    const list: ChatUserProfile[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as Partial<ChatUserProfile>;
      const uid = data?.userId || docSnap.id;
      if (uid) {
        list.push({
          userId: uid,
          name: (data?.name || `User ${uid.slice(-4)}`).trim(),
          avatarUrl: data?.avatarUrl || '',
          createdAt: data?.createdAt || Date.now(),
          updatedAt: data?.updatedAt || data?.createdAt || Date.now(),
          lastMessageText: data?.lastMessageText,
          lastMessageAt: data?.lastMessageAt,
          lastMessageSenderRole: data?.lastMessageSenderRole,
          unreadByAdmin: data?.unreadByAdmin || 0,
          unreadByUser: data?.unreadByUser || 0,
        });
      }
    });
    list.sort(
      (a, b) =>
        (b.lastMessageAt || b.updatedAt || b.createdAt || 0) -
        (a.lastMessageAt || a.updatedAt || a.createdAt || 0)
    );
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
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

  const path = `chat_users/${cleanId}`;
  const now = Date.now();
  try {
    const ref = doc(db, 'chat_users', cleanId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existing = snap.data() as ChatUserProfile;
      return existing;
    }

    const cleanName = (optionalName || `User ${cleanId.slice(-5)}`).trim().slice(0, 60);
    const newProfile: ChatUserProfile = {
      userId: cleanId,
      name: cleanName,
      avatarUrl: '',
      createdAt: now,
      updatedAt: now,
    };
    await setDoc(ref, newProfile);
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
  try {
    return onSnapshot(
      doc(db, 'chat_users', userId),
      (snapshot) => {
        onData(snapshot.exists() ? (snapshot.data() as ChatUserProfile) : null);
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, path);
        onError?.(err);
      }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
    onError?.(err);
    return () => {};
  }
}

/**
 * Real-time subscription to 1-on-1 messages for a specific chatId (= user's userId)
 */
export function subscribeToChatMessages(
  chatId: string,
  onData: (messages: ChatMessage[]) => void,
  onError?: (err: unknown) => void
) {
  const path = `chats/${chatId}/messages`;
  try {
    const q = query(
      collection(db, 'chats', chatId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(150)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const msgs: ChatMessage[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as ChatMessage;
          if (data && data.id && data.text) {
            msgs.push(data);
          }
        });
        onData(msgs);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
        onError?.(err);
      }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    onError?.(err);
    return () => {};
  }
}

/**
 * Sends a real-time message in /chats/{chatId}/messages and updates /chat_users/{chatId}
 */
export async function sendDirectChatMessage(params: {
  chatId: string;
  senderRole: 'user' | 'admin';
  senderName: string;
  text: string;
  userFallbackProfile?: { name: string; avatarUrl: string; createdAt?: number };
}): Promise<boolean> {
  const cleanText = params.text.trim().slice(0, 2000);
  if (!cleanText) return false;

  const now = Date.now();
  const messageId = `m_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const msgPath = `chats/${params.chatId}/messages/${messageId}`;
  const userPath = `chat_users/${params.chatId}`;
  const safeSenderName = (params.senderName || (params.senderRole === 'admin' ? 'Owner' : 'Student')).trim().slice(0, 60);

  try {
    // 1. Ensure /chat_users/{chatId} exists with required schema before or alongside message write
    const userRef = doc(db, 'chat_users', params.chatId);
    const existingUserSnap = await getDoc(userRef);

    const userUpdatePayload: Record<string, any> = {
      userId: params.chatId,
      updatedAt: now,
      lastMessageText: cleanText,
      lastMessageAt: now,
      lastMessageSenderRole: params.senderRole,
    };

    if (!existingUserSnap.exists()) {
      userUpdatePayload.name = (params.userFallbackProfile?.name || safeSenderName).slice(0, 60);
      userUpdatePayload.avatarUrl =
        typeof params.userFallbackProfile?.avatarUrl === 'string' &&
        params.userFallbackProfile.avatarUrl.length <= 340000
          ? params.userFallbackProfile.avatarUrl
          : '';
      userUpdatePayload.createdAt = params.userFallbackProfile?.createdAt || now;
      userUpdatePayload.unreadByAdmin = params.senderRole === 'user' ? 1 : 0;
      userUpdatePayload.unreadByUser = params.senderRole === 'admin' ? 1 : 0;
    } else {
      if (params.senderRole === 'user') {
        userUpdatePayload.unreadByAdmin = increment(1);
        userUpdatePayload.unreadByUser = 0;
      } else {
        userUpdatePayload.unreadByUser = increment(1);
        userUpdatePayload.unreadByAdmin = 0;
      }
    }

    await setDoc(userRef, userUpdatePayload, { merge: true });

    // 2. Write the immutable message document
    await setDoc(doc(db, 'chats', params.chatId, 'messages', messageId), {
      id: messageId,
      senderRole: params.senderRole,
      senderName: safeSenderName,
      text: cleanText,
      createdAt: now,
    });

    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${msgPath} / ${userPath}`);
    return false;
  }
}

/**
 * Resets unread count when either User or Admin views the conversation
 */
export async function markDirectChatAsRead(
  chatId: string,
  readerRole: 'user' | 'admin'
): Promise<void> {
  const path = `chat_users/${chatId}`;
  try {
    const userRef = doc(db, 'chat_users', chatId);
    const snap = await getDoc(userRef);
    if (!snap.exists()) return;

    const data = snap.data();
    if (readerRole === 'admin' && (data.unreadByAdmin || 0) > 0) {
      await setDoc(
        userRef,
        { unreadByAdmin: 0 },
        { merge: true }
      );
    } else if (readerRole === 'user' && (data.unreadByUser || 0) > 0) {
      await setDoc(
        userRef,
        { unreadByUser: 0 },
        { merge: true }
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}
