import { initializeApp, getApps } from 'firebase/app';
import { getFirestore, doc, onSnapshot, setDoc, getDoc } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

// Initialize Firebase App safely (singleton)
export const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);

// Initialize Firestore targeting the configured multi-database ID
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId || undefined);

export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

/**
 * Subscribes in real-time to the global portal configuration.
 * Returns an unsubscribe callback.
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
        console.warn('Firestore subscription warning:', err);
        onError?.(err);
      }
    );
  } catch (err) {
    console.error('Failed to initialize Firestore listener:', err);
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
    await setDoc(
      configRef,
      {
        ownerConfig,
        modules,
        updatedAt,
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.error('Error saving global config to Firestore:', err);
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
    console.warn('Firestore connection check failed:', err);
    return false;
  }
}
