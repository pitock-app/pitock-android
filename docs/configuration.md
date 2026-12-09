# Configuration

## Environment variables

`src/lib/config.ts` reads three public variables. Expo replaces `process.env.EXPO_PUBLIC_*` at build time, so the
names must be written out in full in the code (no dynamic access).

| Variable                         | Meaning                                                        | Rule                                  |
| -------------------------------- | -------------------------------------------------------------- | ------------------------------------- |
| `EXPO_PUBLIC_API_URL`            | Base URL of `pitock-api`. Trailing slashes are stripped.        | Must start with `https://`            |
| `EXPO_PUBLIC_SUPABASE_URL`       | URL of the Supabase project used for auth and Storage.          | Must start with `https://`            |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY`  | Supabase anon (public) key.                                     | Must not be empty                     |

`isConfigured` is true only when all three rules hold. If it is false, the root layout shows "App non
configurata" and the Supabase client is created with a placeholder `.invalid` URL, so no request is made.
HTTPS is required so that the access token never travels in clear text.

Local setup:

```bash
cp .env.example .env.local
# then fill in the three values
```

`.env`, `.env.*` (except `.env.example`) are ignored by git.

> [!WARNING]
> These values are compiled into the APK and can be read by anyone who has it. Never put the Supabase
> `service_role` key, a database URL or LLM provider keys here. Those belong to the backend only.

In CI the same three values come from GitHub repository **Variables** (not Secrets, since they are public);
see [release.md](./release.md).

## Supabase project settings

- Add `pitock://auth/callback` to the project's **Redirect URLs**, otherwise the email-confirmation link cannot
  return to the app.
- The app uploads receipt files to the Storage bucket `receipts` using signed upload URLs issued by the backend.

## `app.json`

| Key                                  | Value / effect                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------ |
| `name`                               | `Pitock`                                                                       |
| `slug`                               | `pitock-android`                                                               |
| `version`                            | `0.1.0`, shown in Settings via `expo-constants`.                                |
| `scheme`                             | `pitock`: deep links such as `pitock://auth/callback`.                          |
| `platforms`                          | `["android"]` only.                                                            |
| `orientation`                        | `default`                                                                      |
| `userInterfaceStyle`                 | `automatic` (follows the system; can be overridden in Settings).                |
| `android.package`                    | `app.pitock`                                                                   |
| `android.versionCode`                | `1` in the repository; overwritten by CI with the workflow run number.          |
| `android.allowBackup`                | `false`: app data (including the stored session) is excluded from Android backups. |
| `android.blockedPermissions`         | `RECORD_AUDIO`, `SYSTEM_ALERT_WINDOW`, `VIBRATE` are removed from the manifest. |
| `android.adaptiveIcon`               | `assets/adaptive-icon.png` on background `#F8FAFC`.                             |
| `icon`                               | `assets/icon.png`                                                              |

### Config plugins

| Plugin                                  | Options                                                                                    |
| --------------------------------------- | ------------------------------------------------------------------------------------------ |
| `expo-router`                           | defaults                                                                                   |
| `expo-secure-store`                     | `configureAndroidBackup: false`, `faceIDPermission: false`                                  |
| `expo-image-picker`                     | Camera permission text (Italian: used to photograph receipts), `microphonePermission: false` |
| `@react-native-community/datetimepicker` | defaults                                                                                  |

After changing `app.json` or plugins, regenerate the native project with `pnpm prebuild`.

## Permissions

The app asks for the camera permission at runtime only when the user taps "Scatta una foto". If it is denied,
the Add screen offers a button that opens the Android app settings. Microphone access is explicitly disabled.

## Values stored on the device

All in `expo-secure-store`:

| Key                  | Contents                                                        |
| -------------------- | --------------------------------------------------------------- |
| Supabase auth keys   | The session (access and refresh token), managed by supabase-js. |
| `pitock.theme`       | `system`, `light` or `dark`.                                    |
| `pitock.dashboard`   | `{ order: string[], closed: string[] }` of dashboard sections.  |

## TypeScript and tooling

- `tsconfig.json` extends `expo/tsconfig.base`, enables `strict` and `noUncheckedIndexedAccess`, maps `@/*` to
  `./src/*` and excludes `android/`.
- `vitest.config.mts` sets the same `@` alias for tests.
- `pnpm-workspace.yaml` sets `nodeLinker: hoisted`: native modules and Gradle look for packages in a flat
  `node_modules`.
