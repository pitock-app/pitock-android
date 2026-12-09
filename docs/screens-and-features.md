# Screens and features

All screens live in `src/app/`. Labels below are the Italian strings shown in the UI.

| Route                | File                          | Header title            | Access     |
| -------------------- | ----------------------------- | ----------------------- | ---------- |
| `/login`             | `login.tsx`                   | (none)                  | signed out |
| `/register`          | `register.tsx`                | Registrati              | signed out |
| `/auth/callback`     | `auth/callback.tsx`           | (none)                  | always     |
| `/` (Dashboard tab)  | `(tabs)/index.tsx`            | Dashboard               | signed in  |
| `/receipts`          | `(tabs)/receipts.tsx`         | Scontrini               | signed in  |
| `/add`               | `(tabs)/add.tsx`              | Aggiungi                | signed in  |
| `/accounts`          | `(tabs)/accounts.tsx`         | Conti                   | signed in  |
| `/chat`              | `(tabs)/chat.tsx`             | Chat                    | signed in  |
| `/settings`          | `(tabs)/settings.tsx`         | Impostazioni            | signed in  |
| `/receipt/[id]`      | `receipt/[id].tsx`            | Scontrino               | signed in  |
| `/receipt/edit?id=`  | `receipt/edit.tsx`            | Correggi                | signed in  |
| `/receipt/manual`    | `receipt/manual.tsx`          | Inserimento manuale     | signed in  |
| `/settings/ai`       | `settings/ai.tsx`             | Provider AI             | signed in  |
| `/settings/usage`    | `settings/usage.tsx`          | Consumo AI              | signed in  |
| `/settings/account`  | `settings/account.tsx`        | Account                 | signed in  |

---

## Authentication screens

### Login (`login.tsx`)

Email and password form; requires both fields, then calls `supabase.auth.signInWithPassword`. Errors are
translated by `authErrorMessage` (invalid credentials, unconfirmed email, rate limit, network). A secondary
button opens Register.

### Register (`register.tsx`)

Client-side checks: email shape, password of at least 8 characters, repeated password must match. Calls
`supabase.auth.signUp` with `emailRedirectTo: pitock://auth/callback`. If no session is returned, it shows
"Controlla la posta" and asks the user to open the confirmation link on the same phone.

### Auth callback (`auth/callback.tsx`)

Opened by `pitock://auth/callback?code=…`. Exchanges the code once with `exchangeCodeForSession` and goes to
`/`. On failure it explains that the link is expired, already used or opened on another phone. See
[architecture.md](./architecture.md#authentication).

---

## Dashboard (`(tabs)/index.tsx`)

Client-side analytics over the user's data for a period.

**Data loading.** `loadDataset(from, to)` (`src/lib/dataset.ts`) fetches every page of
`GET /v1/stats/dataset` (pages of 1000, newest first, up to 50,000 receipts; beyond that a warning says only the
most recent 50,000 are shown). In parallel it fetches `GET /v1/reconciliation` for the same period and adds bank
transactions classified as `expense` (spending without a receipt) as receipts with source `bank` and no line
items. If the reconciliation call fails or there are no accounts, the dashboard shows only receipts.

**Lines.** `buildLines` turns receipts and items into spending lines whose sum always equals the receipt total:
each item with an amount is a line, and any difference from the total becomes a "rest" line (discounts and
rounding, or other receipt entries). A receipt without items becomes one line.

**Controls.**

- Period: this month, last month, 3/6/12 months, this year, or custom dates.
- Filters: store (top 30 stores by spend) and category.
- Summary card: total spent, number of receipts, average per receipt, average per day, days with spending.
- "Personalizza la dashboard": move sections up/down and collapse/show them. The layout is saved in
  SecureStore (`pitock.dashboard`); "Ripristina l'ordine" resets it.

**Sections** (default order):

| Id             | Title                                 | Content                                                                                              |
| -------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `highlights`   | In breve                              | Highest receipt, most frequent store, most expensive day, most bought product.                        |
| `forecast`     | Previsione di questo mese             | End-of-month projection (see below), with cumulative line chart and expected recurring expenses.      |
| `categories`   | Categorie                             | Pie and bars by category; tap a category to list and edit its lines.                                  |
| `periods`      | Spesa per mese / Spesa per anno       | Bars per month (per year when the range spans more than two years).                                   |
| `merchants`    | Negozi                                | Bars per store; tap a store to list and edit its lines (rename merchant).                             |
| `sources`      | Come li hai inseriti                  | Spend by source: photo, file, manual, bank.                                                           |
| `calendar`     | Calendario                            | Monthly heat-map calendar (week starts on Monday) and average spend per weekday.                      |
| `flow`         | Dai negozi alle categorie             | Store › category pairs by spend.                                                                      |
| `avoidability` | Spesa evitabile                       | Index 0–100: "superfluo" counts in full, "utile" for half, unclassified is excluded. Per-period view and per-level purchase lists. |
| `inflation`    | La tua inflazione                     | Price change from first to last purchase, weighted by spend per product; top risers and fallers.     |
| `savings`      | Risparmio possibile                   | What you would have saved by always paying the lowest price found in the period.                     |
| `tips`         | Consigli                              | Generated from store comparison (gap ≥ 5%), unit prices and savings.                                  |
| `products`     | Prodotti su cui spendi di più         | Products by total spend.                                                                              |
| `stores`       | Stesso prodotto, negozi diversi       | Average price per store for products bought in more than one store.                                  |
| `history`      | Andamento dei prezzi                  | Searchable price history of products bought more than once.                                           |
| `units`        | Prezzo al kg e al litro               | Sizes and brands of the same product type compared per kg or litre.                                   |
| `frequency`    | Acquisti frequenti                    | Products by number of purchases, with average price.                                                  |

A product is identified by normalised name, brand and size (falling back to the description).

**Forecast** (`analytics.forecast`). It loads the last 6 months plus the current one (independently of the
selected period, but with the same store/category filters). The daily pace for the remaining days blends the
current month's pace with the past months' pace, weighting the current month more as the month progresses.
Recurring expenses (a store with exactly one receipt in each of the last 3 months, amounts within 10% of their
mean) are excluded from the pace and added once if they have not appeared yet this month.

**Editing from the dashboard.** In the category, store and avoidability drill-downs, tapping a line opens
`EntryEditor` (`src/ui/entry-editor.tsx`):

| Action          | Endpoint                                                   |
| --------------- | ---------------------------------------------------------- |
| Change category | `PATCH /v1/entries/{target}/{id}` with `category`          |
| Rename merchant | `PATCH /v1/entries/{target}/{id}` with `merchantName` (applied to the receipt or bank transaction) |
| Avoidability    | `PUT /v1/avoidability`                                     |
| Delete          | `DELETE /v1/entries/{target}/{id}`                         |

`target` is `item`, `receipt` or `bank`. Deleting an item removes the line and lowers the receipt total;
deleting a receipt-level line deletes the receipt and its file; deleting a bank line removes the transaction
(it comes back if a statement containing it is imported again). "Rest" lines cannot be deleted. "Apri
scontrino" opens the receipt detail (not shown for bank lines).

---

## Receipts (`(tabs)/receipts.tsx`)

- `GET /v1/receipts` with `useInfiniteQuery`, 30 per page, cursor-based, loads more on scroll end, pull to refresh.
- Search box (debounced 400 ms, max 100 chars) mapped to `q`.
- Filters panel: from/to dates, status (`pending_upload`, `uploaded`, `processing`, `extracted`, `failed`),
  category, source (`camera`, `file`, `manual`). Shows the number of active filters and a reset button.
- Each row: thumbnail (cached in memory by receipt id because signed URLs change), merchant, date, category,
  source, status when not extracted, total.
- Auto-refresh every 4 s while any listed receipt is `uploaded` or `processing`.

## Receipt detail (`receipt/[id].tsx`)

- `GET /v1/receipts/{id}`: header with merchant, total, date, source, status; spinner while processing; mapped
  extraction error message if `failed`.
- Image preview for image files, and a button to open the full image or PDF in an external app via the signed URL.
- "Dati" card: brand, VAT number, address, category, payment method, avoidability, VAT total, notes, read
  confidence, provider/model, tokens and AI cost, "corrected by you". "Correggi" opens the edit screen.
- Line items with quantity, unit price, category, avoidability and amount.
- "Rielabora" (only for non-manual receipts in `extracted` or `failed`): `POST /v1/receipts/{id}/reextract`,
  optionally with a provider and model different from the settings. Asks for confirmation.
- Extraction history on demand: `GET /v1/receipts/{id}/extractions`.
- Delete with confirmation: `DELETE /v1/receipts/{id}`.

## Edit receipt (`receipt/edit.tsx`) and manual entry (`receipt/manual.tsx`)

Both use `ReceiptFormView` (`src/ui/receipt-form.tsx`) and the conversions in `src/lib/receipt-form.ts`.

- Fields: merchant, brand, VAT number, address (edit only), date, total, VAT total, currency (3 letters),
  payment method, category, avoidability, notes, and line items (description, quantity, unit price, amount,
  VAT rate, category, brand, size and unit, avoidability). The item's normalised name is not editable; it is
  sent back unchanged, as the API requires.
- Numbers are typed in Italian notation and parsed by `parseNumber`; ambiguous values such as `1.234` are
  rejected with a message naming the field.
- Manual entry requires merchant, date and total, defaults payment method to `sconosciuto` and category to
  `altro`, sends `POST /v1/receipts/manual` and then opens the new receipt. It does not use the LLM.
- Edit sends `PATCH /v1/extractions/{id}`. If the day is unchanged, the original timestamp (with time) is kept.

## Add (`(tabs)/add.tsx`)

| Card      | Behaviour                                                                                                         |
| --------- | ----------------------------------------------------------------------------------------------------------------- |
| Foto      | Requests camera permission, takes photos one part at a time; several parts are uploaded as one receipt (merged into a PDF). If permission is denied, offers a link to Android settings. Recovers a pending camera result if Android killed the app while the camera was open. |
| File      | Gallery (multiple images) or document picker (images and PDF, multiple). Each file is one receipt.                |
| Manuale   | Opens `/receipt/manual`.                                                                                          |

Uploads go through the in-memory queue (`src/lib/upload-queue.ts`), processed one at a time. Each item shows
`In attesa`, `Caricamento…`, `Caricato: lettura in corso`, `Già caricato` (duplicate) or the error, with retry and
remove actions. Tapping a done or duplicate item opens the receipt.

**Share from other apps**: Pitock appears in Android's "Condividi" menu for images, PDFs, CSV, Markdown and
spreadsheets (one or several files, via `expo-share-intent`). The tabs layout calls `useShareIntent`
(`src/lib/share-intent.ts`). Images go to Add, CSV and spreadsheets go to Accounts; for PDFs and mixed shares the app
asks "Scontrino" or "Estratto conto". Nothing uploads by itself: Add shows the shared files with a "Carica" button,
Accounts shows them and each account's button becomes "Importa qui". Files are read through their `content://` URI.
A share received before sign-in is kept by the native module and handled after sign-in, when the tabs mount.

**Upload pipeline** (`src/lib/upload.ts`):

1. Several photos: each is re-encoded to JPEG (max width 1600 px) and merged with `jpegsToPdf`.
2. Single file: the real type is sniffed from the first bytes. Unknown formats (for example HEIC) and images over
   the size limit are re-encoded to JPEG (max width 3000 px); PDFs are never re-encoded.
3. Files over 10,485,760 bytes are rejected client-side (`FILE_TOO_LARGE`); the server remains the authority.
4. SHA-256 of the bytes, then `POST /v1/receipts/upload-url` with source, hash, MIME type, size, optional
   `capturedAt` (camera) and original filename.
5. Upload to Supabase Storage bucket `receipts` with `uploadToSignedUrl`.
6. `POST /v1/receipts/{id}/complete` starts extraction on the backend.

A `DUPLICATE` error marks the item as duplicate and links to the existing receipt (`duplicateOf`).

## Accounts (`(tabs)/accounts.tsx`)

- List of accounts (`GET /v1/bank-accounts`) with kind, number of transactions and date range.
- New account: name (max 60) and kind (`bank`, `credit_card`, `wallet`). The kind is guessed from the name until
  the user picks one (`guessKind`). Duplicate names are reported.
- "Carica estratto": picks one or more files (text/CSV, PDF, xls, xlsx, ods) up to 3 MB each, sends each as
  base64 to `POST /v1/bank-accounts/{id}/import`, and reports imported transactions, duplicates already present
  and whether positive amounts were read as expenses. PDFs are read by the LLM on the backend.
- Delete account with confirmation: `DELETE /v1/bank-accounts/{id}` (receipts are kept).

**Riconciliazione** (shown when at least one account exists), from `GET /v1/reconciliation` (empty dates =
backend default period):

- Totals: overall spending, receipts, expenses without receipt, excluded amounts (transfers, card settlements,
  duplicates).
- "Come si spostano i soldi": net flows income → accounts → other accounts → spending (`accountFlows`); between
  two accounts only the net balance is shown.
- Expenses without a receipt, and a button to categorise uncategorised ones with the LLM
  (`POST /v1/bank-accounts/categorize`).
- Optional list of all transactions with their outcome (`Senza scontrino`, `Scontrino`, `Giroconto`, `Doppione`,
  `Saldo carta`, `Entrata`); covered ones link to their receipt.

## Chat (`(tabs)/chat.tsx`)

- Example questions when empty; free-text question up to 2000 characters.
- `POST /v1/chat` with the last 20 messages. The answer may include charts (`pie`, `line`, bars) rendered with
  the app's chart components, and a `grounded: false` flag that shows a "fallback answer" warning.
- Retry on error, "Nuova conversazione" to clear. The conversation is kept in memory only and cleared on sign-out.

## Settings (`(tabs)/settings.tsx`)

- Account email and included AI quota used/limit (`GET /v1/me`).
- Links to Provider AI, Consumo AI and Account.
- Theme: system, light, dark.
- "Esci": local sign-out.
- App version from `expo-constants`.

### Provider AI (`settings/ai.tsx`)

- `GET /v1/settings/ai`. Mode: `platform` (included quota) or `byok` (own key).
- In `byok` mode: provider (`anthropic`, `openai`, `openrouter`); saved key shown as the last 4 characters and
  verification date; save/replace key (`PUT /v1/settings/ai/keys/{provider}`, which verifies it) and delete key
  (`DELETE …`, the backend falls back to the included quota if it was in use).
- Model: free-text id plus a searchable list from `GET /v1/settings/ai/models` (shows at most 8 matches; flags
  models without image or PDF support). Fallback choice: stop, or use the included quota if your key fails.
- "Prova chiave e modello": `POST /v1/settings/ai/test`.
- "Salva le impostazioni": `PUT /v1/settings/ai` (disabled in `byok` until a key is saved and a model chosen).

### Consumo AI (`settings/usage.tsx`)

- Date range (defaults to the current month) and `GET /v1/usage` grouped by day or model: total cost (USD),
  calls, input/output tokens, unpriced calls warning, token bars and per-model breakdown.
- "Ultime chiamate" across all periods: `GET /v1/usage/calls`, 20 per page, with operation (extraction,
  re-extraction, key test, chat, statement, account categorisation), model, key source, tokens, latency, cost and
  error code; items linked to a receipt open it.

### Account (`settings/account.tsx`)

Permanent deletion of account, receipts, files, statistics and saved keys. The user must type `ELIMINA`; the app
sends `DELETE /v1/account` with `{ confirm: "ELIMINA" }` and then signs out locally.
