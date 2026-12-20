import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

// CRITICAL: Always pass firebaseConfig.firestoreDatabaseId explicitly
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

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
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
}

const QUOTA_PAUSE_STORAGE_KEY = 'unisociety_firestore_quota_paused_until_v1';
const QUOTA_PAUSE_DURATION_MS = 15 * 60 * 1000; // 15 minutes cooldown per session
let quotaPausedUntilMs = 0;
let quotaWarnedThisSession = false;

export function isFirestoreQuotaError(error: unknown): boolean {
  const raw =
    error instanceof Error
      ? `${error.name} ${error.message} ${String((error as { code?: unknown }).code ?? '')}`
      : String(error);
  const lower = raw.toLowerCase();
  return (
    lower.includes('quota limit exceeded') ||
    lower.includes('quota exceeded') ||
    lower.includes('resource-exhausted') ||
    lower.includes('resource_exhausted') ||
    lower.includes('free daily read units') ||
    lower.includes('free daily write units')
  );
}

export function isFirestoreQuotaPaused(): boolean {
  const now = Date.now();
  if (quotaPausedUntilMs > now) return true;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const stored = Number(window.sessionStorage.getItem(QUOTA_PAUSE_STORAGE_KEY) || '0');
      if (Number.isFinite(stored) && stored > now) {
        quotaPausedUntilMs = stored;
        return true;
      }
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return false;
}

export function markFirestoreQuotaPaused(): void {
  const until = Date.now() + QUOTA_PAUSE_DURATION_MS;
  quotaPausedUntilMs = until;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(QUOTA_PAUSE_STORAGE_KEY, String(until));
    }
  } catch {
    // Ignore storage access errors
  }
}

export function resetFirestoreQuotaPaused(): void {
  quotaPausedUntilMs = 0;
  quotaWarnedThisSession = false;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(QUOTA_PAUSE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function logFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  if (isFirestoreQuotaError(error)) {
    markFirestoreQuotaPaused();
    if (!quotaWarnedThisSession) {
      quotaWarnedThisSession = true;
      console.warn(
        'Firestore free daily quota reached — pausing cloud sync and continuing with local storage.',
        { operationType, path }
      );
    }
    return errInfo;
  }
  console.warn('Firestore notice: ', JSON.stringify(errInfo));
  return errInfo;
}

export async function signInWithGoogleAccount(): Promise<User> {
  const result = await signInWithPopup(auth, googleAuthProvider);
  return result.user;
}

export async function signOutGoogleAccount(): Promise<void> {
  resetFirestoreQuotaPaused();
  await signOut(auth);
}

