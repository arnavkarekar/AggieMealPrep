# Authentication

Firebase Auth is the identity provider. The Django API is not: it never sees a
password, and it stores no credential of any kind. The app signs in with
Firebase, gets an ID token, and sends it as `Authorization: Bearer <token>`;
`backend/accounts/authentication.py` verifies that token with the Admin SDK and
maps the uid onto a Django user. Everything in this document is about getting a
Firebase ID token into the client's hands.

## Where the pieces live

| File | Does |
| --- | --- |
| `frontend/lib/firebase.ts` | the `auth` handle, friendly error messages, email verification, password reset, password re-auth |
| `frontend/lib/oauth.ts` | Google and Apple sign-in, account linking, provider re-auth |
| `frontend/app/login.tsx` | the screen: email/password, Google, Apple, and the "connect your accounts" detour |
| `backend/accounts/views.py` | `GET /api/auth/me`, `POST /api/auth/providers/refresh`, `DELETE /api/auth/account` |

## Sign-in methods

Enable each one in the Firebase console under **Authentication → Sign-in
method** before it will work, whatever the client is configured with.

### Email and password

Works everywhere with no extra configuration. `signUp` in
`store/AppContext.tsx` creates the account; `login.tsx` then calls
`sendVerificationEmail()` so the confirmation link goes out while the address
is still fresh in the user's mind.

Email verification is **sent but not enforced**. Nothing in the app is gated on
`emailVerified` today. If that changes, gate it on the server: the ID token
carries an `email_verified` claim and `/api/auth/me` returns it, so a client
check alone would be theatre.

### Google

`lib/oauth.ts` exports two entry points:

- `useGoogleSignIn()` — the hook to use from a screen. Returns
  `{ available, inProgress, signIn }`.
- `signInWithGoogle()` — a plain function. Works on **web only**, where
  Firebase runs the whole flow in a pop-up; on a device it returns
  `{ status: 'unavailable' }` and you want the hook.

**Web needs no client ID.** The Firebase pop-up uses the OAuth client Firebase
created for you when you enabled Google sign-in. So the Google button is always
available on web, even in a checkout with an empty `.env`.

**A device needs a client ID.** Fill these in
`frontend/aggie-meal-prep/.env` (they are already listed in `.env.example`):

```
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=<...>.apps.googleusercontent.com
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=<...>.apps.googleusercontent.com
EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID=<...>.apps.googleusercontent.com
```

To get them: **Google Cloud console → APIs & Services → Credentials → Create
credentials → OAuth client ID**, in the *same project* as the Firebase app
(Firebase projects are Google Cloud projects). Create one client per platform:

- **Web application** — Firebase already made one called
  "Web client (auto created by Google Service)". Reuse it.
> **The application id is a placeholder.** `app.aggiemealprep` is a neutral
> identifier chosen so the OAuth and Apple sign-in flows have something to bind
> to. Replace it with one on a domain you actually control before any build you
> intend to ship — Apple and Google both verify ownership, and a `edu.tamu.*`
> id would be claiming the university's namespace for a project that is not
> theirs. It appears in three places: `expo.ios.bundleIdentifier`,
> `expo.android.package` and the second entry of `expo.scheme`, and it must
> match whatever the Google OAuth clients are registered against.

- **iOS** — bundle ID `app.aggiemealprep` (matches
  `expo.ios.bundleIdentifier` in `app.json`).
- **Android** — package name `app.aggiemealprep` plus the signing
  certificate's SHA-1 fingerprint. For a development build, that is the debug
  keystore's; for a release build, EAS holds the keystore and
  `eas credentials` prints the fingerprint.

Restart Expo after editing `.env` — `EXPO_PUBLIC_*` values are inlined at build
time, not read at runtime.

If the client ID for the current platform is missing, the Google button is not
rendered. Nothing crashes and email/password still works.

#### Redirect URIs

This is where Google sign-in on a device usually goes wrong.

Left alone, `expo-auth-session`'s Google provider builds the redirect from the
app's own application id: **`app.aggiemealprep:/oauthredirect`** (one
slash — that is not a typo). That is deliberate, and `lib/oauth.ts` does *not*
override it: Google's iOS and Android OAuth client types validate the
redirect's scheme against the bundle id or the reversed client id, and they
reject `aggiemealprep://oauthredirect` with `redirect_uri_mismatch`.

That is also why `app.json` declares two schemes:

```json
"scheme": ["aggiemealprep", "app.aggiemealprep"]
```

`aggiemealprep` stays first and remains the app's own deep-link scheme for
expo-router; `app.aggiemealprep` exists so the OAuth redirect can get back
into the app. Both are registered by Continuous Native Generation — do not hand-
edit `ios/` or `android/`.

On the **Web application** client, add your web origins to *Authorised redirect
URIs*: `http://localhost:8081` while developing, and the deployed origin later.

#### Expo Go

Under Expo Go the redirect is `exp://<your-lan-ip>:8081/--/oauthredirect`, and
Google will not accept it: a Web client requires `http`/`https`, and an
iOS/Android client requires the bundle-id scheme. The hosted proxy that used to
paper over this (`auth.expo.io`) was removed in SDK 48.

So: **test Google sign-in in a development build**, not Expo Go.

```bash
npx expo run:ios      # or run:android
# or, without Xcode:
npx eas-cli@latest build --profile development
```

Email/password and Apple sign-in both work in Expo Go, so this only blocks the
one button.

If you do need Google in Expo Go, set `EXPO_PUBLIC_GOOGLE_REDIRECT_URI` to a
redirect you have registered and can route back to the app. That variable
exists for exactly this and is otherwise left blank.

### Apple

iOS only, via `expo-apple-authentication` and
`OAuthProvider('apple.com')`. Hidden on Android and web — `useAppleSignIn()`
reports `available: false` there, and also on an iOS device too old to support
it, so the button appears only once that answer is in rather than flashing and
vanishing.

**The App Store requires Apple sign-in once any other third-party sign-in is
offered** (App Review Guideline 4.8). Offering Google without Apple is a
rejection. If the Google button is ever removed, Apple's may go too — not
before.

Configuration, all already in place:

- `app.json`: `"plugins": ["expo-apple-authentication"]` and
  `"ios": { "usesAppleSignIn": true }`.
- Firebase console → Sign-in method → **Apple**: enable it. For a native-only
  iOS app no Services ID or key is needed; Firebase verifies the identity token
  against the bundle id.
- Apple Developer portal: the **Sign In with Apple** capability on the App ID.
  EAS adds the `com.apple.developer.applesignin` entitlement from
  `usesAppleSignIn` during the build.

#### The nonce

Worth reading twice, because getting it backwards fails in a way that looks
like a server bug:

1. Generate a random raw string (`Crypto.randomUUID()`).
2. Give **Apple** the SHA-256 hash of it (`Crypto.digestStringAsync`, hex).
   Apple copies that hash into the identity token's `nonce` claim.
3. Give **Firebase** the **raw** string as `rawNonce`. Firebase hashes it
   itself and checks the two agree.

Sending the hash to both means Firebase hashes an already-hashed value, the
comparison fails, and the credential is rejected as a replay attempt.

#### The name

Apple returns the user's name on the **first** sign-in and never again, and
Apple's identity tokens carry no `name` claim at all. `signInWithApple` writes
it onto the Firebase profile there and then; if that write is removed, those
accounts have no display name for good.

## One person, one account

Two providers with the same email address must not become two accounts. There
are two regimes, and `lib/oauth.ts` handles both.

**"One account per email address" ON** (the Firebase default). Firebase links
the providers itself. Nothing to do.

**OFF.** Signing in with Google using an email that already has a password
account raises `auth/account-exists-with-different-credential`. The provider
credential is parked in memory and the caller gets:

```ts
{ status: 'needs-password', email, message }
```

`login.tsx` switches to its `link` mode, locks the email field, and asks for
the password. On submit it calls `completePendingLink(email, password)`, which
signs in with the password — *proving the account is theirs* — and only then
attaches the Google or Apple credential. Trusting a matching email address
instead would let anyone who can create a Google account with someone's address
walk into that someone's food log.

The parked credential is held in a module-level `Map` and dropped the moment it
is used or the app restarts. It is a bearer token for someone's Google account;
it has no business on disk.

When a user is *already signed in* and runs a provider flow, `oauth.ts` links
rather than replacing the session, so "connect Google" from a settings screen
adds a method instead of swapping accounts.

After any linking, call `POST /api/auth/providers/refresh` so the server's copy
of the provider list catches up — an ID token only names the provider that
minted it.

## Re-authentication

Firebase refuses to delete an account or change an email unless the user signed
in within the last five minutes (`auth/requires-recent-login`), and
`DELETE /api/auth/account` refuses for the same reason
(`REAUTH_MAX_AGE_SECONDS` in `backend/accounts/views.py`).

- `reauthenticateWithPassword(password)` in `lib/firebase.ts` — password
  accounts.
- `reauthenticate({ password? })` in `lib/oauth.ts` — looks at
  `providerData` and re-runs Apple on iOS or the Google pop-up on web, falling
  back to the password. A Google account on a device is the one gap: that flow
  lives in a hook, so the screen owning the button has to drive it, and
  `reauthenticate` throws `auth/requires-recent-login` with a message saying so
  rather than pretending.

## Error messages

`authErrorMessage(error)` in `lib/firebase.ts` maps a provider code to one
sentence a student can act on. Add new codes there, not in screens.

Two helpers matter alongside it:

- `isAuthCancellation(error)` — true when the user closed the sheet, pop-up or
  browser. Every provider spells this differently (`auth/popup-closed-by-user`,
  `ERR_REQUEST_CANCELED`, our own `oauth/cancelled`). Check it **first** and
  show nothing; a red error line for "I changed my mind" reads as a
  malfunction.
- `requiresRecentLogin(error)` — route to the re-auth prompt.

## Server endpoints

All under `/api/auth/`, all authenticated with a Firebase ID token, all
answering errors as `{"error": {code, message}}`. Each path matches with and
without a trailing slash.

### `GET /api/auth/me`

The caller's identity. This is the "does the server know me?" call the client
makes immediately after signing in — the identity row is created on the way in
by `FirebaseAuthentication`, so a 200 here *is* the registration. There is no
separate sign-up endpoint and there does not need to be one.

```json
{
  "uid": "…",
  "email": "you@tamu.edu",
  "email_verified": true,
  "display_name": "…",
  "photo_url": "",
  "providers": ["password", "google.com"],
  "created_at": "2026-12-09T…Z"
}
```

Identity only. The user's *profile* — name, units, goals — belongs to the
tracker app under `/api/me/`.

`404 not_found` means the request authenticated some other way (a Django
session on the admin site) and there is no Firebase account behind it.

### `POST /api/auth/providers/refresh`

Re-reads the Firebase user record through the Admin SDK and updates `providers`
and `email_verified` on the identity row. Returns the same body as
`/api/auth/me`. Call it after linking a provider or confirming an email.

- `404 not_found` — the Firebase account was deleted in the console.
- `503 firebase_unavailable` — the server has no service account.

### `DELETE /api/auth/account`

Deletes the Firebase user **and** the Django user, which cascades through
everything the tracker app scopes to them. `204` on success.

Firebase is deleted first on purpose. If that half fails, nothing is gone and
the user can retry; the other order would leave a successful-looking delete
behind which the next sign-in quietly replaces with a fresh empty account.

- `403 reauth_required` — the token's `auth_time` is more than five minutes
  old, or there is no `auth_time` to read (a session login, or the dev
  fallback). Re-authenticate and retry. This endpoint fails closed: it is the
  one place where guessing wrong cannot be undone.
- `503 firebase_unavailable` — no service account, so the Firebase side cannot
  be deleted. Nothing is deleted.

## Running the server without a service account

`backend/secrets/firebase-admin.json` is not in the repository and must not
be; `backend/secrets/` is gitignored whole. `backend/secrets/README.md` says
how to get the key and how to tell it apart from the public web config. Without it `settings.FIREBASE_READY` is `False`, and
`FirebaseAuthentication` refuses every token rather than trusting what it
cannot verify — which is the right failure, but makes the API unusable.

For local work there is `DEV_FAKE_UID`: set it (and leave `DJANGO_DEBUG` on)
and requests are served as that uid, or as whatever `X-Dev-Uid` says. It is
ignored unless `DEBUG` is on, so an instance that loses its key in production
fails closed instead of opening up.

`DELETE /api/auth/account` deliberately does **not** honour the dev fallback:
no verified claims means no `auth_time`, which means `reauth_required`.

## Tests

`backend/accounts/tests/` patches `firebase_admin.auth.verify_id_token` and
runs under `override_settings(FIREBASE_READY=True, …)`, so no credentials are
needed anywhere. See `tests/support.py` for the helpers — note that it patches
`verify_id_token` alone rather than the whole `firebase_admin.auth` module,
because the authentication class catches real exception classes off it and a
`MagicMock` cannot be used in an `except`.

```bash
cd backend && .venv/bin/python manage.py test accounts
```

Two of those tests skip until the tracker app has a migration: deleting a user
cascades into its tables, and they do not exist yet.
