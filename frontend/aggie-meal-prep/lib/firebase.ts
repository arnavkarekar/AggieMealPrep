import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  type Auth,
  type Persistence,
  type User,
  EmailAuthProvider,
  getAuth,
  initializeAuth,
  reauthenticateWithCredential,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { Platform } from 'react-native';

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing ${name}. Add it to frontend/aggie-meal-prep/.env and restart Expo.`);
  }
  return value;
}

const firebaseConfig = {
  apiKey: requiredEnv('EXPO_PUBLIC_FIREBASE_API_KEY'),
  authDomain: requiredEnv('EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN'),
  projectId: requiredEnv('EXPO_PUBLIC_FIREBASE_PROJECT_ID'),
  storageBucket: requiredEnv('EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: requiredEnv('EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID'),
  appId: requiredEnv('EXPO_PUBLIC_FIREBASE_APP_ID'),
};

const app: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);

function createAuth(firebaseApp: FirebaseApp): Auth {
  if (Platform.OS === 'web') {
    return getAuth(firebaseApp);
  }

  // The React Native persistence helper is exported by the native Firebase auth
  // build. The public web type declarations do not include it.
  const { getReactNativePersistence } = require('firebase/auth') as {
    getReactNativePersistence: (storage: typeof AsyncStorage) => Persistence;
  };

  try {
    return initializeAuth(firebaseApp, {
      persistence: getReactNativePersistence(AsyncStorage),
    });
  } catch {
    return getAuth(firebaseApp);
  }
}

export const auth = createAuth(app);

/**
 * Firestore handle for per-user data.
 *
 * No extra credentials: the app is identified by the same EXPO_PUBLIC_FIREBASE_*
 * config above, the signed-in user is identified by their Auth token, and what
 * that user may touch is decided by the security rules in firestore.rules.
 *
 * Plain getFirestore, not initializeFirestore with a persistent cache: the
 * persistent cache needs IndexedDB, which React Native does not have. Offline
 * support comes from the AsyncStorage copy in store/AppContext.tsx instead.
 */
export const db = getFirestore(app);

/** The `code` off a Firebase, Expo or hand-raised auth error, or `''`. */
export function authErrorCode(error: unknown): string {
  if (typeof error === 'object' && error && 'code' in error) {
    return String((error as { code: unknown }).code);
  }
  return '';
}

/**
 * Codes that mean "the user changed their mind", not "something broke".
 *
 * Every provider spells it differently: Firebase's popup helpers report
 * `auth/popup-closed-by-user`, expo-apple-authentication throws
 * `ERR_REQUEST_CANCELED`, and a dismissed expo-auth-session browser is
 * surfaced here as `oauth/cancelled`. None of them deserve a red error line —
 * callers should check this first and simply do nothing.
 */
const CANCELLATION_CODES: ReadonlySet<string> = new Set([
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/user-cancelled',
  'auth/web-storage-unsupported',
  'oauth/cancelled',
  'ERR_REQUEST_CANCELED',
  'ERR_CANCELED',
]);

export function isAuthCancellation(error: unknown): boolean {
  return CANCELLATION_CODES.has(authErrorCode(error));
}

/** True when Firebase wants a fresh sign-in before it will do as it is asked. */
export function requiresRecentLogin(error: unknown): boolean {
  return authErrorCode(error) === 'auth/requires-recent-login';
}

export function authErrorMessage(error: unknown): string {
  switch (authErrorCode(error)) {
    case 'auth/invalid-email':
      return 'Enter a valid email address.';
    case 'auth/missing-password':
      return 'Enter your password.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email or password is incorrect.';
    case 'auth/email-already-in-use':
      return 'An account with that email already exists. Log in instead.';
    case 'auth/weak-password':
      return 'Use at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Try again in a few minutes.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact support.';

    // -- OAuth: the user walked away ------------------------------------
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/user-cancelled':
    case 'oauth/cancelled':
    case 'ERR_REQUEST_CANCELED':
    case 'ERR_CANCELED':
      return 'Sign-in was cancelled.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in window. Allow pop-ups and try again.';

    // -- OAuth: two providers, one person -------------------------------
    case 'auth/account-exists-with-different-credential':
      return 'That email already signs in a different way here. Use that method once and the two will be connected.';
    case 'auth/credential-already-in-use':
      return 'That account is already connected to a different AggieMealPrep login.';
    case 'auth/provider-already-linked':
      return 'That sign-in method is already connected to this account.';
    case 'auth/email-already-in-use-by-another-provider':
      return 'That email is already in use by another sign-in method.';
    case 'oauth/pending-link-expired':
      return 'That sign-in attempt expired. Start again.';
    case 'oauth/no-id-token':
      return 'The sign-in finished but returned nothing we can use. Try again.';
    case 'oauth/not-configured':
      return 'That sign-in method is not set up in this build.';
    case 'oauth/failed':
      return 'The sign-in provider rejected the request. Try again.';

    // -- Destructive actions and verification ---------------------------
    case 'auth/requires-recent-login':
      return 'For your security, sign in again before making this change.';
    case 'auth/operation-not-allowed':
      return 'That sign-in method is turned off for this project.';
    case 'auth/unverified-email':
      return 'Verify your email address first — check your inbox for the link.';
    case 'auth/invalid-action-code':
    case 'auth/expired-action-code':
      return 'That link has expired. Ask for a new one.';
    case 'auth/no-current-user':
      return 'You are signed out. Sign in again.';

    default:
      return 'Something went wrong. Try again.';
  }
}

/** An error shaped like Firebase's, so `authErrorMessage` can speak for it. */
export function authError(code: string, message?: string): Error & { code: string } {
  const error = new Error(message ?? code) as Error & { code: string };
  error.code = code;
  return error;
}

function currentUserOrThrow(): User {
  const user = auth.currentUser;
  if (!user) throw authError('auth/no-current-user', 'No one is signed in.');
  return user;
}

/**
 * Send (or re-send) the "confirm your email" link.
 *
 * Firebase rate-limits this itself and answers `auth/too-many-requests`, so
 * there is no local cooldown to get out of step with the server's.
 */
export async function sendVerificationEmail(): Promise<void> {
  const user = currentUserOrThrow();
  if (user.emailVerified) return;
  await sendEmailVerification(user);
}

/**
 * Re-read the user record and report whether the email is verified now.
 *
 * `user.emailVerified` is a snapshot from the cached ID token, so a user who
 * clicked the link in their mail app still looks unverified until the record
 * is reloaded. Call this when the app returns to the foreground.
 */
export async function refreshEmailVerified(): Promise<boolean> {
  const user = currentUserOrThrow();
  await reload(user);
  return user.emailVerified;
}

export async function requestPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

/**
 * Prove it is still the account holder at the keyboard.
 *
 * Firebase requires this within the last five minutes before it will delete an
 * account or change an email, and so does `DELETE /api/auth/account` — see
 * `REAUTH_MAX_AGE_SECONDS` in backend/accounts/views.py. Providers other than
 * email/password go through `reauthenticate` in lib/oauth.ts instead.
 */
export async function reauthenticateWithPassword(password: string): Promise<void> {
  const user = currentUserOrThrow();
  if (!user.email) {
    throw authError('auth/unverified-email', 'This account has no email address to confirm.');
  }
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
}

/** Sign-in methods Firebase has on file for the current user, e.g. `password`. */
export function currentProviderIds(): string[] {
  return auth.currentUser?.providerData.map((info) => info.providerId) ?? [];
}
