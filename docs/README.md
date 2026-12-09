# pitock-android developer documentation

Developer documentation for the Pitock Android app (React Native + Expo, Expo Router, TanStack Query,
Supabase auth, typed client for `pitock-api`).

| Document                                           | Read it when you want to…                                                       |
| -------------------------------------------------- | ------------------------------------------------------------------------------- |
| [architecture.md](./architecture.md)               | understand how the code is organised, how navigation, state and auth work       |
| [screens-and-features.md](./screens-and-features.md) | know what each screen does and which endpoints it calls                       |
| [api-client.md](./api-client.md)                   | call the backend, regenerate types, handle errors                               |
| [configuration.md](./configuration.md)             | set environment variables or change `app.json`                                  |
| [development.md](./development.md)                 | set up the project, run it on a device or emulator, run tests                   |
| [release.md](./release.md)                         | build an APK/AAB, understand signing and the Play Store release workflow        |

Conventions used across the code base:

- TypeScript in `strict` mode with `noUncheckedIndexedAccess`; the `@/` import alias points to `src/`.
- User-facing strings and code comments are in Italian.
- Dates are grouped by day in the `Europe/Rome` time zone, the same way the API groups them.
- Money is formatted with `Intl.NumberFormat("it-IT")`; amounts typed by the user are parsed in Italian notation (`1.234,56`).
