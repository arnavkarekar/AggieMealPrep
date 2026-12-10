/**
 * Google and Apple sign-in, and the rule that one person is one account.
 *
 * The shape of the problem: Firebase is the identity provider, but neither
 * Google nor Apple will talk to a React Native app directly. So the app gets an
 * **ID token** from the provider — through `expo-auth-session` for Google on a
 * device, a Firebase popup for Google on the web, `expo-apple-authentication`
 * for Apple on iOS — and hands that token to Firebase as a credential. The
 * server never sees any of it; it only ever verifies the Firebase ID token that
 * comes out the far end (see backend/accounts/authentication.py).
 *
 * Every entry point returns a `SocialSignInResult` rather than throwing on the
 * ordinary outcomes, because "the user closed the browser" is not an error and
 * "that email already has a password here" needs a conversation, not a red
 * line of text.
 *
 * What works where:
 *
 * | | Google | Apple |
 * | --- | --- | --- |
 * | Web            | Firebase popup, no client ID needed | hidden |
 * | Dev build       | expo-auth-session + native client ID | yes |
 * | Expo Go         | needs a redirect URI Google accepts — see docs/AUTH.md | yes |
 * | Android/web     | — | hidden (Apple is iOS-only) |
 *
 * The buttons hide themselves when the current platform has nothing to work
 * with, so a checkout with no OAuth credentials in `.env` still builds, runs
 * and signs people in with email and password.
 */

import * as AppleAuthentication from 'expo-apple-authentication';
import * as AuthSession from 'expo-auth-session';
import * as Google from 'expo-auth-session/providers/google';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import {
  type AuthCredential,
  type UserCredential,
  GoogleAuthProvider,
  OAuthProvider,
  linkWithCredential,
  linkWithPopup,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { auth, authError, authErrorCode, isAuthCancellation } from './firebase';

// Closes the sign-in pop-up when the web build is loaded as the OAuth
// redirect target. A no-op on native, and required on web.
WebBrowser.maybeCompleteAuthSession();

/**
 * Client IDs, read statically so Expo's build-time substitution of
 * `EXPO_PUBLIC_*` actually fires — a computed `process.env[name]` is not
 * rewritten and would be `undefined` in a release bundle.
 */
const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() || undefined;
const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim() || undefined;
const GOOGLE_ANDROID_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID?.trim() || undefined;
/** Escape hatch for Expo Go, where the generated `exp://` URI needs replacing. */
const GOOGLE_REDIRECT_URI_OVERRIDE =
  process.env.EXPO_PUBLIC_GOOGLE_REDIRECT_URI?.trim() || undefined;

/**
 * Where Google sends the user back to — usually nothing we should decide.
 *
 * Left `undefined`, the provider builds `edu.tamu.aggiemealprep:/oauthredirect`
 * on a device from the app's own application id, and that is the *only* shape
 * Google's iOS and Android OAuth client types will accept: they validate the
 * redirect's scheme against the bundle id (or the reversed client id). Handing
 * them `aggiemealprep://oauthredirect` instead gets a `redirect_uri_mismatch`,
 * which is why both schemes are declared in app.json and this stays empty.
 *
 * The override exists for Expo Go, whose redirect is `exp://<lan-ip>:8081/...`
 * and which Google will not accept at all — see docs/AUTH.md.
 */
export const googleRedirectUri = GOOGLE_REDIRECT_URI_OVERRIDE;

/** What the provider will use on a device when nothing is overridden. */
export const expectedNativeRedirectUri = AuthSession.makeRedirectUri({
  native: 'edu.tamu.aggiemealprep:/oauthredirect',
});

/** The client ID this platform needs. iOS and Android fall back to the web one. */
const nativeGoogleClientId =
  Platform.OS === 'ios'
    ? (GOOGLE_IOS_CLIENT_ID ?? GOOGLE_WEB_CLIENT_ID)
    : Platform.OS === 'android'
      ? (GOOGLE_ANDROID_CLIENT_ID ?? GOOGLE_WEB_CLIENT_ID)
      : GOOGLE_WEB_CLIENT_ID;

/**
 * Whether the Google button can do anything if pressed.
 *
 * On web the Firebase pop-up carries its own OAuth client (the one Firebase
 * created when Google sign-in was enabled in the console), so no
 * `EXPO_PUBLIC_GOOGLE_*` value is needed. On a device there is no such
 * fallback: without a client ID there is nothing to ask.
 */
export const googleSignInConfigured = Platform.OS === 'web' || Boolean(nativeGoogleClientId);

export type SocialProvider = 'google.com' | 'apple.com';

export type SocialSignInResult =
  /** Signed in as a provider account (new or returning). */
  | { status: 'signed-in'; provider: SocialProvider; user: UserCredential }
  /** The provider was attached to the account that was already signed in. */
  | { status: 'linked'; provider: SocialProvider; user: UserCredential }
  /** The user dismissed the browser, pop-up or Apple sheet. Say nothing. */
  | { status: 'cancelled'; provider: SocialProvider }
  /** Not possible here: wrong platform, or no client ID in this build. */
  | { status: 'unavailable'; provider: SocialProvider; message: string }
  /**
   * The email already has a **password** account. Collect that password and
   * call {@link completePendingLink} — that links the two rather than leaving
   * the user with a second, empty account.
   */
  | { status: 'needs-password'; provider: SocialProvider; email: string; message: string };

/**
 * Provider credentials parked while we ask for the matching password.
 *
 * Kept in memory only, and dropped the moment it is used or the app restarts:
 * a credential is a bearer token for someone's Google or Apple account and has
 * no business on disk.
 */
const pendingLinks = new Map<string, { provider: SocialProvider; credential: AuthCredential }>();

const linkKey = (email: string) => email.trim().toLowerCase();

export function hasPendingLink(email: string): boolean {
  return pendingLinks.has(linkKey(email));
}

/**
 * Finish the link a `needs-password` result started.
 *
 * Signing in with the password proves the account is theirs; only then is the
 * Google or Apple credential attached. The alternative — trusting a matching
 * email address — would let anyone who can create a Google account with
 * someone's address walk into that someone's food log.
 */
export async function completePendingLink(
  email: string,
  password: string
): Promise<UserCredential> {
  const key = linkKey(email);
  const pending = pendingLinks.get(key);
  if (!pending) {
    throw authError('oauth/pending-link-expired', 'No sign-in is waiting to be linked.');
  }

  const signedIn = await signInWithEmailAndPassword(auth, key, password);
  try {
    await linkWithCredential(signedIn.user, pending.credential);
  } catch (error) {
    // The password was right and they are signed in, which is what they asked
    // for. A provider that is already attached is not a failure.
    if (authErrorCode(error) !== 'auth/provider-already-linked') throw error;
  } finally {
    pendingLinks.delete(key);
  }
  return signedIn;
}

/**
 * Turn a provider credential into a Firebase session, one account per person.
 *
 * Three cases, in the order they actually happen:
 *
 * 1. Someone is already signed in — they are adding a provider to the account
 *    they have, so link instead of replacing the session.
 * 2. Nobody is signed in and the credential is new or known — plain sign-in.
 * 3. Nobody is signed in and Firebase says the email belongs to a *different*
 *    provider (`auth/account-exists-with-different-credential`, raised only
 *    when "one account per email address" is off in the console). The
 *    credential is parked and the caller asks for the password.
 */
async function signInOrLink(
  provider: SocialProvider,
  credential: AuthCredential
): Promise<SocialSignInResult> {
  const current = auth.currentUser;
  if (current) {
    try {
      return { status: 'linked', provider, user: await linkWithCredential(current, credential) };
    } catch (error) {
      const code = authErrorCode(error);
      // Already linked, or that provider account belongs to another Firebase
      // user. Either way, signing in with it is the honest outcome — it is the
      // account the user just authenticated as.
      if (code === 'auth/provider-already-linked' || code === 'auth/credential-already-in-use') {
        return { status: 'signed-in', provider, user: await signInWithCredential(auth, credential) };
      }
      throw error;
    }
  }

  try {
    return { status: 'signed-in', provider, user: await signInWithCredential(auth, credential) };
  } catch (error) {
    if (authErrorCode(error) !== 'auth/account-exists-with-different-credential') throw error;
    const email = emailFromError(error);
    if (!email) throw error;

    pendingLinks.set(linkKey(email), { provider, credential });
    return {
      status: 'needs-password',
      provider,
      email,
      message: `${email} already signs in with a password here. Enter it once and we will connect the two.`,
    };
  }
}

function emailFromError(error: unknown): string {
  if (typeof error !== 'object' || !error) return '';
  const data = (error as { customData?: { email?: unknown } }).customData;
  return typeof data?.email === 'string' ? data.email : '';
}

// ---------------------------------------------------------------------------
// Google
// ---------------------------------------------------------------------------

/**
 * Google sign-in on the web, where Firebase runs the whole flow in a pop-up.
 *
 * Exported as a plain function because nothing about it needs React, and
 * screens outside the login screen (Settings, say, to connect Google to an
 * existing account) can call it directly. On a device it reports `unavailable`:
 * there is no pop-up, and the hook below is the way in.
 */
export async function signInWithGoogle(): Promise<SocialSignInResult> {
  if (Platform.OS !== 'web') {
    return {
      status: 'unavailable',
      provider: 'google.com',
      message: 'Use the useGoogleSignIn() hook on this platform.',
    };
  }

  const provider = new GoogleAuthProvider();
  // Firebase remembers the last account otherwise, which looks broken to
  // anyone trying to sign in as someone else.
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    const current = auth.currentUser;
    if (current) {
      return { status: 'linked', provider: 'google.com', user: await linkWithPopup(current, provider) };
    }
    return { status: 'signed-in', provider: 'google.com', user: await signInWithPopup(auth, provider) };
  } catch (error) {
    if (isAuthCancellation(error)) return { status: 'cancelled', provider: 'google.com' };
    if (authErrorCode(error) === 'auth/account-exists-with-different-credential') {
      const email = emailFromError(error);
      const credential = GoogleAuthProvider.credentialFromError(error as never);
      if (email && credential) {
        pendingLinks.set(linkKey(email), { provider: 'google.com', credential });
        return {
          status: 'needs-password',
          provider: 'google.com',
          email,
          message: `${email} already signs in with a password here. Enter it once and we will connect the two.`,
        };
      }
    }
    throw error;
  }
}

export interface GoogleSignIn {
  /** False when the button should not be shown at all. */
  available: boolean;
  /** True while the browser or pop-up is open. */
  inProgress: boolean;
  signIn: () => Promise<SocialSignInResult>;
}

/**
 * Stand-in client ID for a build that has none.
 *
 * `Google.useIdTokenAuthRequest` throws from inside a `useMemo` when the
 * current platform's client ID is `undefined` — during render, so there is no
 * catching it and no conditional way to skip the hook. Feeding it an obviously
 * fake value keeps the screen alive; `available` is false and `signIn` refuses
 * before anything is ever prompted, so the value is never sent anywhere.
 */
const UNCONFIGURED_CLIENT_ID = 'unconfigured.apps.googleusercontent.com';

/** How long to wait for Google's code-for-token exchange before giving up. */
const EXCHANGE_TIMEOUT_MS = 90_000;

interface IdTokenWaiter {
  resolve: (idToken: string) => void;
  reject: (error: unknown) => void;
  /** The response already on screen when the attempt began; not ours. */
  baseline: AuthSession.AuthSessionResult | null;
}

/**
 * Google sign-in as a hook, because on a device the request has to be built
 * and loaded (discovery document, PKCE verifier) before it can be prompted.
 *
 * The awkward part is where the ID token arrives. On an installed app the
 * provider runs the authorisation-**code** flow and then exchanges the code
 * for tokens itself, inside an effect — so `promptAsync()` resolves with the
 * bare code, and the `id_token` only shows up later in the hook's `response`.
 * Hence the deferred: `promptAsync()` tells us whether the user got as far as
 * approving, and `response` tells us what they approved with.
 */
export function useGoogleSignIn(): GoogleSignIn {
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    clientId: nativeGoogleClientId ?? UNCONFIGURED_CLIENT_ID,
    webClientId: GOOGLE_WEB_CLIENT_ID,
    iosClientId: GOOGLE_IOS_CLIENT_ID,
    androidClientId: GOOGLE_ANDROID_CLIENT_ID,
    redirectUri: googleRedirectUri,
    scopes: ['openid', 'profile', 'email'],
  });

  const [inProgress, setInProgress] = useState(false);
  const mounted = useRef(true);
  const latestResponse = useRef<AuthSession.AuthSessionResult | null>(null);
  const waiter = useRef<IdTokenWaiter | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    latestResponse.current = response;
    const pending = waiter.current;
    if (!response || !pending || response === pending.baseline) return;
    waiter.current = null;

    if (response.type === 'success') {
      const idToken = response.params?.id_token || response.authentication?.idToken;
      if (idToken) pending.resolve(idToken);
      else pending.reject(authError('oauth/no-id-token', 'Google returned no ID token.'));
      return;
    }
    if (response.type === 'error') {
      pending.reject(
        authError('oauth/failed', response.error?.message ?? 'Google rejected the sign-in.')
      );
      return;
    }
    pending.reject(authError('oauth/cancelled', 'Sign-in was cancelled.'));
  }, [response]);

  const signIn = useCallback(async (): Promise<SocialSignInResult> => {
    // On web Firebase runs the whole flow in a pop-up against its own OAuth
    // client, so none of the request plumbing above is involved.
    if (Platform.OS === 'web') {
      setInProgress(true);
      try {
        return await signInWithGoogle();
      } finally {
        if (mounted.current) setInProgress(false);
      }
    }

    if (!nativeGoogleClientId) {
      return {
        status: 'unavailable',
        provider: 'google.com',
        message: 'Google sign-in is not configured in this build.',
      };
    }
    if (!request) {
      return {
        status: 'unavailable',
        provider: 'google.com',
        message: 'Google sign-in is still getting ready. Try again in a moment.',
      };
    }

    setInProgress(true);
    const baseline = latestResponse.current;
    const idTokenPromise = new Promise<string>((resolve, reject) => {
      waiter.current = { resolve, reject, baseline };
    });
    // Nothing reads this promise on the paths that abandon it, and an
    // unobserved rejection is a red screen in development.
    idTokenPromise.catch(() => {});

    try {
      const prompted = await promptAsync();
      if (prompted.type === 'error') {
        waiter.current = null;
        throw authError(
          'oauth/failed',
          prompted.error?.message ?? 'Google rejected the sign-in request.'
        );
      }
      if (prompted.type !== 'success') {
        // cancel, dismiss, locked — back in the app with nothing to show.
        waiter.current = null;
        return { status: 'cancelled', provider: 'google.com' };
      }

      const idToken = await withTimeout(idTokenPromise, EXCHANGE_TIMEOUT_MS);
      return await signInOrLink('google.com', GoogleAuthProvider.credential(idToken));
    } catch (error) {
      if (isAuthCancellation(error)) return { status: 'cancelled', provider: 'google.com' };
      throw error;
    } finally {
      waiter.current = null;
      if (mounted.current) setInProgress(false);
    }
  }, [promptAsync, request]);

  return {
    available: googleSignInConfigured && (Platform.OS === 'web' || Boolean(request)),
    inProgress,
    signIn,
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(authError('oauth/failed', 'Google took too long to answer.')),
      ms
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

// ---------------------------------------------------------------------------
// Apple
// ---------------------------------------------------------------------------

/**
 * Apple sign-in on iOS.
 *
 * The nonce is the part worth reading twice. Apple is handed the **SHA-256
 * hash** of a random string and copies it into the identity token's `nonce`
 * claim; Firebase is handed the **raw** string and hashes it itself to check
 * the two agree. Sending the same value to both — the easy mistake — means
 * Firebase hashes an already-hashed nonce, the comparison fails, and the
 * credential is rejected as a replay.
 */
export async function signInWithApple(): Promise<SocialSignInResult> {
  if (Platform.OS !== 'ios') {
    return {
      status: 'unavailable',
      provider: 'apple.com',
      message: 'Apple sign-in is available on iOS only.',
    };
  }
  if (!(await AppleAuthentication.isAvailableAsync())) {
    return {
      status: 'unavailable',
      provider: 'apple.com',
      message: 'This device cannot sign in with Apple.',
    };
  }

  const rawNonce = Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    rawNonce
  );

  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
  } catch (error) {
    if (isAuthCancellation(error)) return { status: 'cancelled', provider: 'apple.com' };
    throw error;
  }

  if (!credential.identityToken) {
    throw authError('oauth/no-id-token', 'Apple returned no identity token.');
  }

  const result = await signInOrLink(
    'apple.com',
    new OAuthProvider('apple.com').credential({
      idToken: credential.identityToken,
      rawNonce,
    })
  );

  await adoptAppleName(result, credential.fullName);
  return result;
}

/**
 * Save the name Apple gave us, once.
 *
 * Apple returns `fullName` on the very first sign-in and never again, and
 * Apple's own identity tokens carry no `name` claim — so if it is not written
 * to the Firebase profile here, the account has no display name for good.
 */
async function adoptAppleName(
  result: SocialSignInResult,
  fullName: AppleAuthentication.AppleAuthenticationCredential['fullName']
): Promise<void> {
  if (result.status !== 'signed-in' && result.status !== 'linked') return;
  if (!fullName) return;

  const user = result.user.user;
  if (user.displayName) return;

  const name = AppleAuthentication.formatFullName(fullName).trim();
  if (!name) return;

  try {
    await updateProfile(user, { displayName: name });
  } catch {
    // A cosmetic field. Losing it is not worth failing a successful sign-in.
  }
}

export interface AppleSignIn {
  available: boolean;
  inProgress: boolean;
  signIn: () => Promise<SocialSignInResult>;
}

/**
 * Whether to show an Apple button, and how to press it.
 *
 * Availability is asynchronous — `isAvailableAsync` answers false on an iPad
 * running an old iOS as well as on Android and web — so the button appears
 * only once the answer is in, rather than flashing and disappearing.
 */
export function useAppleSignIn(): AppleSignIn {
  const [available, setAvailable] = useState(false);
  const [inProgress, setInProgress] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    if (Platform.OS === 'ios') {
      AppleAuthentication.isAvailableAsync()
        .then((ok) => {
          if (mounted.current) setAvailable(ok);
        })
        .catch(() => {
          if (mounted.current) setAvailable(false);
        });
    }
    return () => {
      mounted.current = false;
    };
  }, []);

  const signIn = useCallback(async (): Promise<SocialSignInResult> => {
    setInProgress(true);
    try {
      return await signInWithApple();
    } finally {
      if (mounted.current) setInProgress(false);
    }
  }, []);

  return { available, inProgress, signIn };
}

// ---------------------------------------------------------------------------
// Re-authentication before destructive actions
// ---------------------------------------------------------------------------

/**
 * Prove the account holder is present, using whatever they signed in with.
 *
 * `DELETE /api/auth/account` refuses a token whose `auth_time` is more than
 * five minutes old, and Firebase refuses to delete the user itself for the
 * same reason. This produces a fresh `auth_time` either way.
 *
 * A password account needs the password, so the caller must supply it; a
 * Google or Apple account re-runs the provider flow, which is silent if the
 * provider still has a session.
 */
export async function reauthenticate(options: { password?: string } = {}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw authError('auth/no-current-user', 'No one is signed in.');

  const providers = user.providerData.map((info) => info.providerId);

  if (providers.includes('apple.com') && Platform.OS === 'ios') {
    const result = await signInWithApple();
    if (result.status === 'cancelled') throw authError('oauth/cancelled', 'Cancelled.');
    return;
  }

  if (providers.includes('google.com')) {
    if (Platform.OS === 'web') {
      const result = await signInWithGoogle();
      if (result.status === 'cancelled') throw authError('oauth/cancelled', 'Cancelled.');
      return;
    }
    // On a device the Google flow lives in a hook, so the screen that owns the
    // button has to drive it. Fall through to the password path if there is
    // one, and say so plainly if there is not.
    if (!providers.includes('password')) {
      throw authError(
        'auth/requires-recent-login',
        'Sign in with Google again, then retry this action.'
      );
    }
  }

  if (!options.password) {
    throw authError('auth/missing-password', 'Enter your password to confirm.');
  }

  const { reauthenticateWithPassword } = await import('./firebase');
  await reauthenticateWithPassword(options.password);
}
