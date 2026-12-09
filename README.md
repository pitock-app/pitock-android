<div align="center">

# 🧾 pitock-android

**The Android app of Pitock: photograph a receipt, let the LLM read it, see where your money goes.**

_Pitock_ (from Piedmontese _pitòch_, "stingy") is a personal finance tool for people who want to know exactly where their grocery money goes.

![Expo](https://img.shields.io/badge/Expo-SDK_58-000020?logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React_Native-0.88-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![TanStack Query](https://img.shields.io/badge/TanStack_Query-5-FF4154?logo=reactquery&logoColor=white)
![Supabase](https://img.shields.io/badge/Auth-Supabase-3FCF8E?logo=supabase&logoColor=white)
![Vitest](https://img.shields.io/badge/tests-Vitest-6E9F18?logo=vitest&logoColor=white)

[Backend → `pitock-api`](https://github.com/pitock-app/pitock-api) · [Web app → `pitock-web`](https://github.com/pitock-app/pitock-web) · [Developer docs → `docs/`](./docs/README.md)

</div>

---

## 📱 What it does

A native React Native + Expo app (Android only) that offers the same features as the web app. It talks to the
`pitock-api` backend over HTTPS and uses Supabase for authentication and for uploading receipt files. The UI is in Italian.

| Tab / screen      | What it offers                                                                                                                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Dashboard**     | Period picker, store and category filters, totals, forecast for the current month, categories, stores, calendar, avoidable spending, personal inflation, savings, tips, product prices. Sections can be reordered and collapsed. |
| **Scontrini**     | Receipt list with search and filters (dates, status, category, source), infinite scroll, auto-refresh while the LLM is still reading a receipt.                                    |
| **Aggiungi**      | Camera (a long receipt can be shot in several parts and is merged into one PDF), gallery, images/PDF from files, manual entry. In-memory upload queue with retry.                  |
| **Conti**         | Bank accounts, credit cards and wallets; statement import (CSV, Excel, PDF, Markdown); reconciliation that counts every expense once; LLM categorisation of uncovered expenses.     |
| **Chat**          | Questions about your own spending, answered by the backend with optional charts.                                                                                                    |
| **Impostazioni**  | Included AI quota or your own key (Anthropic, OpenAI, OpenRouter), model choice and test, AI usage and cost, theme, sign-out, account deletion.                                     |

Full description: [docs/screens-and-features.md](./docs/screens-and-features.md).

---

## 🚀 Quick start

**Requirements:** Node.js 24, pnpm (version pinned in `packageManager`), JDK 17 and the Android SDK to build the native project.

```bash
pnpm install
cp .env.example .env.local   # fill in API URL, Supabase URL and anon key (HTTPS only)
pnpm start                   # Expo dev server
```

To build an installable release APK locally:

```bash
pnpm prebuild                # generates android/ from app.json
pnpm apk                     # ./gradlew assembleRelease
```

The three `EXPO_PUBLIC_*` values are inlined into the JavaScript bundle at build time. If any is missing or
not HTTPS, the app shows an "App non configurata" screen and makes no requests. See
[docs/configuration.md](./docs/configuration.md).

---

## 📜 Scripts

| Script           | What it does                                                                         |
| ---------------- | ------------------------------------------------------------------------------------ |
| `pnpm start`     | `expo start`, the Metro/Expo development server.                                     |
| `pnpm prebuild`  | `expo prebuild --platform android --no-install`, regenerates the native `android/` project. |
| `pnpm apk`       | `cd android && ./gradlew assembleRelease`, builds a release APK.                     |
| `pnpm api:types` | Regenerates `src/lib/schema.d.ts` from `openapi/openapi.json` with `openapi-typescript`. |
| `pnpm typecheck` | `tsc --noEmit`.                                                                      |
| `pnpm test`      | `vitest run --dir tests`.                                                            |

---

## 🏗️ At a glance

```
src/
├─ app/    expo-router screens (file-based routing): (tabs)/, receipt/, settings/, auth/callback, login, register
├─ lib/    API client, Supabase, session, upload pipeline, analytics, formatting, preferences
└─ ui/     shared components, charts (react-native-svg), receipt form, theme
openapi/   copy of the pitock-api OpenAPI contract
tests/     Vitest unit tests
store/     Play Store listing text and images
```

Every push to `main` builds a signed AAB and publishes it to the Google Play production track
(`.github/workflows/release.yml`). See [docs/release.md](./docs/release.md).

## 📚 Documentation

| Document                                                     | Contents                                                        |
| ------------------------------------------------------------ | --------------------------------------------------------------- |
| [docs/architecture.md](./docs/architecture.md)               | Folders, routing, state, TanStack Query, auth flow, theme       |
| [docs/screens-and-features.md](./docs/screens-and-features.md) | Every screen and what it does                                 |
| [docs/api-client.md](./docs/api-client.md)                   | Typed client, tokens, 401 handling, errors, endpoints used      |
| [docs/configuration.md](./docs/configuration.md)             | Environment variables, `app.json`, permissions                  |
| [docs/development.md](./docs/development.md)                 | Setup, running on device or emulator, tests                     |
| [docs/release.md](./docs/release.md)                         | APK/AAB builds, signing, CI release, Play Store listing         |
