import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInAnonymously,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import { getAI, GoogleAIBackend } from 'firebase/ai';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import firebaseConfig from '../../firebase-applet-config.json';

function resolveEnvValue(
  envVal: string | undefined,
  fallback: string
): string {
  if (
    envVal &&
    envVal.trim().length > 0 &&
    !envVal.startsWith('YOUR_') &&
    !envVal.startsWith('MY_')
  ) {
    return envVal.trim();
  }
  return fallback;
}

const resolvedConfig = {
  apiKey: resolveEnvValue(import.meta.env.VITE_FIREBASE_API_KEY, firebaseConfig.apiKey),
  authDomain: resolveEnvValue(
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    firebaseConfig.authDomain
  ),
  projectId: resolveEnvValue(
    import.meta.env.VITE_FIREBASE_PROJECT_ID,
    firebaseConfig.projectId
  ),
  storageBucket: resolveEnvValue(
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    firebaseConfig.storageBucket
  ),
  messagingSenderId: resolveEnvValue(
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    firebaseConfig.messagingSenderId
  ),
  appId: resolveEnvValue(import.meta.env.VITE_FIREBASE_APP_ID, firebaseConfig.appId),
};

export const app = initializeApp(resolvedConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const ai = getAI(app, { backend: new GoogleAIBackend() });

const recaptchaKey = resolveEnvValue(
  import.meta.env.VITE_RECAPTCHA_SITE_KEY,
  firebaseConfig.recaptchaSiteKey || ''
);

if (typeof window !== 'undefined' && recaptchaKey) {
  if (import.meta.env.DEV) {
    (self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN =
      true;
  }
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(recaptchaKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (err) {
    console.warn('App Check initialization skipped:', err);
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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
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
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function signInHostWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signInGuestAnonymously() {
  return signInAnonymously(auth);
}

export async function signOutUser() {
  return signOut(auth);
}
