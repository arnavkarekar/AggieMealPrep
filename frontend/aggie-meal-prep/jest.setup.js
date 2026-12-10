/**
 * Placeholder Firebase config for tests.
 *
 * `lib/firebase` validates its env at import time and throws if a key is
 * missing, which is right: a release build with no API key should fail loudly
 * at startup rather than at the first sign-in. But it means importing anything
 * that transitively reaches `lib/api` — including the pure, network-free
 * helpers in `store/dining` — needs the variables present.
 *
 * These are deliberately obvious fakes. No test here talks to Firebase or to
 * the network; if one ever does, `demo-` values make the mistake loud instead
 * of letting a test quietly hit a real project.
 */

process.env.EXPO_PUBLIC_FIREBASE_API_KEY ??= 'demo-api-key';
process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ??= 'demo.firebaseapp.com';
process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ??= 'demo-project';
process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ??= 'demo-project.appspot.com';
process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ??= '000000000000';
process.env.EXPO_PUBLIC_FIREBASE_APP_ID ??= '1:000000000000:web:demo';
