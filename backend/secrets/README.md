# backend/secrets/

Nothing in here is in the repository. `.gitignore` excludes the whole
directory except this file.

## `firebase-admin.json`

The Firebase Admin SDK private key. Without it the server cannot verify ID
tokens, so every authenticated request is rejected with 401 and the startup log
says so.

To get one: Firebase console → ⚙ Project settings → **Service accounts** →
**Generate new private key**. Save the download here as `firebase-admin.json`.
The downloaded name (`<project>-firebase-adminsdk-<id>.json`) also works
as-is — `config/settings.py` globs for it.

A real key looks like this:

```json
{
  "type": "service_account",
  "project_id": "aggiemealprep",
  "private_key": "-----BEGIN PRIVATE KEY-----\n...",
  "client_email": "firebase-adminsdk-...@....iam.gserviceaccount.com"
}
```

**It is not the Firebase web config.** That one holds `apiKey`, `authDomain`
and `appId`, is public, and belongs in the Expo app's `.env` as
`EXPO_PUBLIC_FIREBASE_*`. Saving it here under a service-account name is the
usual cause of a server that 401s everything; the loader now names such a file
in the startup log rather than ignoring it.

## In production

Don't ship a file. Pass the same JSON through `FIREBASE_SERVICE_ACCOUNT_JSON`,
or mount it and point `FIREBASE_CREDENTIALS_PATH` at the mount. Both take
priority over anything found here.
