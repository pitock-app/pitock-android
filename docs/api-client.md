# API client

The app talks to `pitock-api` through a client generated from the backend's OpenAPI contract.

## Contract and generated types

- `openapi/openapi.json` is a copy of the Pitock API contract (OpenAPI 3.1, bearer JWT security scheme: the
  Supabase `access_token`).
- `pnpm api:types` runs `openapi-typescript` and writes `src/lib/schema.d.ts`. Never edit that file by hand.
- When the backend contract changes: replace `openapi/openapi.json` with the new version, run `pnpm api:types`,
  then `pnpm typecheck` to find the call sites that need updating.
- Schema types are exposed as `Schemas` from `src/lib/api.ts`:

```ts
import { api, type Schemas } from "@/lib/api";
type Receipt = Schemas["ReceiptDetail"];
```

## Client

`src/lib/client.ts` exports `createApiClient(baseUrl, auth, send?)`, a thin wrapper around `openapi-fetch`
(`createClient<paths>`) with a custom `fetch`. `src/lib/api.ts` creates the single app-wide instance `api` with
`config.apiUrl` (trailing slashes removed) and a token source backed by Supabase.

```ts
export interface TokenSource {
  getAccessToken(): Promise<string | null>;
  refreshAccessToken(): Promise<string | null>;
  onSessionExpired(): Promise<void>;
}
```

| Method               | Implementation in `api.ts`                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------ |
| `getAccessToken`     | `supabase.auth.getSession()` → `access_token`.                                                               |
| `refreshAccessToken` | `supabase.auth.refreshSession()`; `null` on error.                                                           |
| `onSessionExpired`   | `supabase.auth.getUser()`; signs out locally only if Supabase really rejects the user (not on `AuthRetryableFetchError`, so a session survives being offline). |

The optional `send` parameter replaces `fetch`; the tests use it to simulate responses.

### Request flow and 401 handling

```mermaid
flowchart TD
  A[Request] --> B[Attach Bearer access token]
  B --> C{Response 401?}
  C -- no --> R[Return response]
  C -- yes --> D[refreshAccessToken]
  D --> E{New token?}
  E -- yes --> F[Retry once with cloned request]
  F --> G{401 again?}
  G -- no --> R2[Return retry response]
  G -- yes --> H[onSessionExpired]
  E -- no --> H
  H --> R3[Return original 401]
```

The request is cloned before sending, so the retry carries the same body. There is exactly one retry.

## `unwrap` and errors

Every call is wrapped in `unwrap`, which returns `data` or throws, as TanStack Query expects:

```ts
const receipts = await unwrap(api.GET("/v1/receipts", { params: { query: { limit: 30 } } }));
```

- If the fetch itself throws (no network, unreachable host), `unwrap` throws `ApiError("NETWORK", 0, …)`.
- If the response is not OK, it throws `ApiError.fromResponse(body, status)`, which reads the backend error
  envelope `{ error: { code, message, duplicateOf? } }`. Missing fields fall back to `UNKNOWN` and `Errore <status>`.

`ApiError` (`src/lib/errors.ts`) has `code`, `status`, `message` and optional `duplicateOf` (used by the upload
queue to link to the existing receipt on `DUPLICATE`).

### User-facing messages

| Function                        | Purpose                                                                                                 |
| ------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `errorMessage(err)`             | Italian message for an `ApiError` code (falls back to the server message), or a generic message.        |
| `extractionErrorMessage(code)`  | Message for the `errorCode` saved on a failed receipt (`NOT_A_RECEIPT`, `INVALID_OUTPUT`, `TIMEOUT`, …). |
| `authErrorMessage(err)`         | Message for Supabase Auth errors (invalid credentials, unconfirmed email, existing user, weak password, 429, network). |

API error codes with a dedicated message: `NETWORK`, `UNAUTHORIZED`, `NOT_FOUND`, `DUPLICATE`, `UPLOAD_MISSING`,
`UPLOAD_MISMATCH`, `UNSUPPORTED_FILE_TYPE`, `FILE_TOO_LARGE`, `USER_KEY_MISSING`, `USER_KEY_INVALID`,
`USER_KEY_QUOTA`, `RATE_LIMITED`, `PLATFORM_QUOTA_EXCEEDED`, `PROVIDER_UNAVAILABLE`, `SERVICE_UNAVAILABLE`,
`INTERNAL`.

`ErrorText` and `ErrorCard` in `src/ui/components.tsx` render any error through these helpers.

### Retry policy

The `QueryClient` retries a failed query at most twice, and only for network errors (`status 0`), 5xx responses or
errors that are not `ApiError`. 4xx responses fail immediately.

## Endpoints used by the app

| Endpoint                                   | Method(s)          | Used by                                   |
| ------------------------------------------ | ------------------ | ----------------------------------------- |
| `/v1/me`                                   | GET                | Settings                                  |
| `/v1/receipts`                             | GET                | Receipts list                             |
| `/v1/receipts/{id}`                        | GET, DELETE        | Receipt detail, edit                      |
| `/v1/receipts/{id}/extractions`            | GET                | Receipt detail (history)                  |
| `/v1/receipts/{id}/reextract`              | POST               | Receipt detail                            |
| `/v1/receipts/upload-url`                  | POST               | Upload pipeline                           |
| `/v1/receipts/{id}/complete`               | POST               | Upload pipeline                           |
| `/v1/receipts/manual`                      | POST               | Manual entry                              |
| `/v1/extractions/{id}`                     | PATCH              | Edit receipt                              |
| `/v1/entries/{target}/{id}`                | PATCH, DELETE      | Dashboard entry editor                    |
| `/v1/avoidability`                         | PUT                | Dashboard entry editor                    |
| `/v1/stats/dataset`                        | GET                | Dashboard (all pages)                     |
| `/v1/reconciliation`                       | GET                | Dashboard, Accounts                       |
| `/v1/bank-accounts`                        | GET, POST          | Accounts                                  |
| `/v1/bank-accounts/{id}`                   | DELETE             | Accounts                                  |
| `/v1/bank-accounts/{id}/import`            | POST               | Accounts (statement import, base64 body)  |
| `/v1/bank-accounts/categorize`             | POST               | Accounts                                  |
| `/v1/chat`                                 | POST               | Chat                                      |
| `/v1/settings/ai`                          | GET, PUT           | Provider AI                               |
| `/v1/settings/ai/keys/{provider}`          | PUT, DELETE        | Provider AI                               |
| `/v1/settings/ai/models`                   | GET                | Provider AI                               |
| `/v1/settings/ai/test`                     | POST               | Provider AI                               |
| `/v1/usage`                                | GET                | Consumo AI                                |
| `/v1/usage/calls`                          | GET                | Consumo AI                                |
| `/v1/account`                              | DELETE             | Account                                   |

The contract also contains `/v1/stats`, which the app does not call: the dashboard computes its statistics on the
device from `/v1/stats/dataset`.

## Direct Supabase calls

Besides authentication, the app uses Supabase directly in one place: uploading receipt files to the Storage bucket
`receipts` with `uploadToSignedUrl(path, token, …)`, where `path` and `token` come from
`POST /v1/receipts/upload-url`. All other data goes through `pitock-api`.

## Limits enforced on the client

| Limit                              | Value                     | Where                                     |
| ---------------------------------- | ------------------------- | ----------------------------------------- |
| Receipt upload size                | 10,485,760 bytes          | `src/lib/files.ts` (mirrors the API default `MAX_UPLOAD_BYTES`) |
| Accepted receipt types             | JPEG, PNG, WebP, PDF      | `sniffMimeType` (others re-encoded to JPEG) |
| Statement file size                | 3 MB                      | `(tabs)/accounts.tsx` (sent as base64 JSON) |
| Chat message length / history sent | 2000 chars / 20 messages  | `src/lib/chat-store.ts`                   |
| Dashboard dataset                  | 50,000 receipts, pages of 1000 | `src/lib/dataset.ts`                 |
