# Development

## Requirements

| Tool         | Version                                                                 |
| ------------ | ----------------------------------------------------------------------- |
| Node.js      | 24 (the version used in CI)                                             |
| pnpm         | pinned in `package.json` → `packageManager`                             |
| JDK          | 17 (the version used in CI)                                             |
| Android SDK  | needed to build the native project and to run an emulator              |

A running `pitock-api` and a Supabase project are needed to use the app; there is no offline or mock mode.

## Setup

```bash
pnpm install
cp .env.example .env.local     # EXPO_PUBLIC_API_URL, EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY
```

All URLs must be HTTPS (see [configuration.md](./configuration.md)). For a backend running on your machine, expose
it through an HTTPS URL reachable from the phone or emulator; `http://` values make the app show the
"App non configurata" screen.

## Running the app

```bash
pnpm start          # expo start: Metro bundler and Expo dev server
```

The app uses native modules (secure store, camera, image manipulator, file system, date picker), so run it in a
development build on an emulator or a USB-connected device. One way, with the standard Expo CLI:

```bash
pnpm prebuild       # generate android/ from app.json
npx expo run:android
```

After changing `app.json`, config plugins or native dependencies, run `pnpm prebuild` again. The `android/`
folder is generated and ignored by git.

Environment variables are inlined when the bundle is built: after editing `.env.local`, restart Metro (and rebuild
the APK for release builds).

### Testing the email-confirmation deep link

The callback is `pitock://auth/callback?code=…`. With a real sign-up, open the confirmation email on the same
device: the link opens the app and the code is exchanged with the PKCE verifier stored on that device. Opening it
on another device fails by design.

## Scripts

| Script           | Command                                                    |
| ---------------- | ---------------------------------------------------------- |
| `pnpm start`     | `expo start`                                               |
| `pnpm prebuild`  | `expo prebuild --platform android --no-install`            |
| `pnpm apk`       | `cd android && ./gradlew assembleRelease`                  |
| `pnpm api:types` | `openapi-typescript openapi/openapi.json -o src/lib/schema.d.ts` |
| `pnpm typecheck` | `tsc --noEmit`                                             |
| `pnpm test`      | `vitest run --dir tests`                                   |

## Tests

Unit tests use Vitest and run in Node; they cover the pure logic in `src/lib/`, not the screens.

| File                      | What it covers                                                                                           |
| ------------------------- | -------------------------------------------------------------------------------------------------------- |
| `tests/core.test.ts`      | API client: on 401 it refreshes and retries with the same body; session-expired callback when refresh does not help; network errors become `NETWORK`. MIME sniffing and hex encoding. Italian number parsing, including rejection of ambiguous values. |
| `tests/analytics.test.ts` | `buildLines` (totals reconcile with discounts and missing items; Italian day assignment), line filters, products (sizes, savings, store comparison, price changes, per-litre comparison, discounts ignored), avoidability index, forecast (no history; recurring expenses counted once), weekday averages starting on Monday. |
| `tests/bank.test.ts`      | Only expenses without a receipt are added to the dataset; net flows between accounts; account kind guessed from the name. |
| `tests/forms.test.ts`     | `jpegsToPdf` produces correct xref offsets and one JPEG per page; form conversion reports the invalid field; edit keeps the original time when the day is unchanged. |

```bash
pnpm test
pnpm typecheck
```

Both run in CI before every release build.

## Working on the code

- Add a screen by creating a file under `src/app/`; register it in the right `Stack.Protected` group in
  `src/app/_layout.tsx` to set its title and access rule.
- Call the backend only through `api` + `unwrap`, inside TanStack Query hooks. After a mutation that changes data
  shown elsewhere, invalidate queries (most screens call `invalidateQueries()` with no key).
- Show errors with `ErrorText` / `ErrorCard`; add new error codes to `API_MESSAGES` in `src/lib/errors.ts`.
- Keep calculation logic in `src/lib/` as pure functions and test it in `tests/`.
- Use `useTheme()` colours instead of hard-coded ones so light and dark themes keep working.
- When the backend contract changes, update `openapi/openapi.json`, run `pnpm api:types` and `pnpm typecheck`.
