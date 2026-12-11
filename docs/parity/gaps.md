# Stato parità (condiviso)

Fase corrente: 5 — verifica visiva su Pixel 9 Pro XL (app.pitock.parity, wm 1082x2688 d420, font_scale 1.0; originali 1344x2992 d480, font 1.3, night yes).

Lotto 1 (APK 4723cfb): login 6.17/7.05/6.07, register 10.76/10.76, shell dashboard 8.50/8.75, usermenu 8.61/8.84, nav-receipts 4.21, receipts default 4.21 dark 4.59 scroll 4.21 filtri 2.91. Cause: centraggio auth include nav bar; segmented periodo e DateField sfondo ardesia; miniature senza icona; FAB basso; filtri dashboard. Correzioni unite su main (8f542ac, 0905a6d: t.muted usato come sfondo → t.soft, centraggio auth, FAB, labelStyle filtri, safeFileUrl in src/ui/file-url.ts anche nel dettaglio).

FERMATO (2026-12-11, utente soddisfatto: "per me va bene possiamo stoppare").
Fatto oggi su main: 9086eb4 (tolto href: null dalle tab nascoste: expo-router 58 rimandava alla Dashboard dettaglio scontrino, form e impostazioni); 2f52966 (blur Dimezis /4, dialog centrato nel viewport, logo header +7 sotto, cattura web con --font-render-hinting=none; web ricatturata 106/106); ab776eb (descrizione movimenti in Riconciliazione va a capo come sulla web); footer solo in Impostazioni > Account (scelta utente, diverge dalla web).
Lotti 1+2 dopo correzioni (pixelmatch): shell 1.49-1.74, receipts 1.44-2.00, receipt-detail 0.45/0.77, dialog 0.93/1.79, form-focus 2.56, reconciliation 3.66/3.88; login/register non ricatturati (serve logout). Review: 83-99.5% della diff è sui glifi; con tolleranza ±2px tutte <0.3% tranne dialog-rilancia 0.61.
Non fatto (utente ha scelto di fermarsi): eccezione "tolleranza ±2px" non decisa; spostamento verticale testo in reconciliation lasciato (scelta utente); compensazione ceil fontSize RN (TextAttributeProps.kt:193) e lineHeight (CustomLineHeightSpan.kt:21); padding campi data (DateInput); anello focus all'apertura dialog rilancia; deep link pitock://receipt/<id> con app già aperta non naviga, e i deep link non seguono i path web (/dashboard, /receipts/<id>); lotti dashboard, add, settings, chat; stati vuoto/errore/caricamento con mock; animazioni; report.md.
Telefono: app.pitock.parity ancora installata (tema app chiaro); impostazioni del telefono ripristinate.

Storico fase 4: Livello dati (e3fbcb8..2ce672b, review ok) e componenti base (7567e46, review ok) su main; eccezioni protette chiuse (056ccd0).

Ondata 1 (in corso): auth+shell, dashboard, receipts, receipt-detail+edit. Ondata 2: chat, reconciliation, settings*, add+manuale (dopo receipt-form).

## Decisioni utente (2026-12-10)
- Approvate modifiche al livello dati: (a) sync-web-lib.sh + calcoli dashboard e periodi consumo, (b) stati coda upload, (c) testi errori auth, (d) validazione form e quadratura, (e) GET /v1/me. Eccezioni temporanee in protected-paths.txt, da rimuovere a fine fase 4.
- Approvate dipendenze @react-native-picker/picker, expo-sharing (3f1750a).
- Approvate tutte le eccezioni elencate sotto.

## Fondamenta
| Passo | Esito |
|---|---|
| Estrazione web (fase 1) | ok — inventory.md |
| Token, icone, motion, componenti base, shell, blur, toast, menu, chat-dialog | 54c8412, 721aed2 |
| Review 1 | CORREZIONI (16 punti) → applicate 5a24747 |
| Review 2 | CORREZIONI (A-E) → applicate 7920fff |
| Review 3 | 1 correzione bassa (Tabs flexGrow) + rischio crash useRoute → applicate 3c221cd. Fondamenta APPROVATE |

## Eccezioni APPROVATE
- Non riproducibili: underline-offset, maniglia resize textarea chat, datalist Chrome.
- Card share intent e permesso fotocamera solo Android; keyboardType default per importi.
- Toast sotto i Modal RN (100ms in chiusura dialog, o toast con chat aperta): sulla web il toaster sta sopra tutto.
- Link footer Privacy/Cookie/Termini aprono il browser (nessuna schermata legale nell'app).
- Back Android con dialog aperto chiude il dialog (nella TWA tornerebbe alla pagina precedente).

## Eccezioni proposte (da approvare a fine fase 5)
- Pull-to-refresh (index, receipts, accounts, receipt/[id]): in Chrome/TWA il gesto ricarica tutta la pagina; su Android fa un refetch che mantiene lista e filtri. Proposta: tenerlo.

- Chiave API: secureTextEntry al posto di -webkit-text-security (pallini equivalenti).
- Export JSON: foglio di condivisione Android al posto del download diretto (stesso nome file, mime, endpoint).
- Dashboard: blur di picker e hero non riprodotti (sotto c'è sfondo uniforme: nessun pixel diverso); colori calendario con mix oklab approssimato sul composito della card (reviewer: accettabile).

- Foto in più pezzi: Android li unisce in PDF nella coda (livello dati); la web li cuce in un unico JPEG con stato "Unione delle foto…".

## Note pre-esistenti
- Miniature scontrini: Android non applica `safeFileUrl` della web all'URL dell'immagine (era così prima della fase 4).

## Gap per schermata

Dettaglio riga per riga (differenze, causa file:riga, correzione esatta): `docs/parity/gaps/A-auth-shell-dashboard-chat.md`, `docs/parity/gaps/B-receipts-add-settings.md`.

| Schermata | Android | Gap alta / media / bassa | Dipende da | Esito |
|---|---|---|---|---|
| login | src/app/login.tsx | 5 / 4 / 0 | Screen auth, Field height/error; testi errore in src/lib/errors.ts (protetto) | merged 70df5a3, attesa verifica visiva |
| register | src/app/register.tsx | 7 / 5 / 0 | Screen auth, Checkbox Chrome (stato selezionato da catturare) | merged 70df5a3, attesa verifica visiva |
| auth callback | src/app/auth/callback.tsx | 0 / 0 / 1 | — | merged 70df5a3, attesa verifica visiva |
| shell / user menu | src/app/(tabs)/_layout.tsx | 0 / 0 / 2 | hook GET /v1/me (dati) | merged 70df5a3, attesa verifica visiva |
| dashboard | src/app/(tabs)/index.tsx, src/ui/dash.tsx, charts.tsx | 16 / 12 / 3 | Select, DateField, BarList, ChartTooltip, DataTable, AnimatedNumber; calcoli web in src/lib/shared (dati) | merged, attesa verifica visiva |
| chat | src/ui/chat-panel.tsx | 5 / 3 / 0 | Input multiline, DataTable | merged, attesa verifica visiva (tastiera nel Modal da verificare) |
| receipts | src/app/(tabs)/receipts.tsx | 7 / 5 / 1 | Select, DateField, StatusBadge/SourceBadge | merged, attesa verifica visiva |
| receipt-detail (+ edit inline) | src/app/(tabs)/receipt/[id].tsx, edit.tsx, src/ui/receipt-form.tsx | 15 / 5 / 0 | Select, Field, DateField datetime, Dialog; validazione (dati?) | merged, attesa verifica visiva |
| reconciliation | src/app/(tabs)/accounts.tsx, src/ui/flow.tsx | 6 / 4 / 0 | Select, DateField, toast description, DataTable/details | merged, attesa verifica visiva (contenitore Sankey dipende da ChartCard dashboard) |
| add (foto, file, coda) | src/app/(tabs)/add.tsx | 6 / 0 / 0 | Tabs, Progress; stati coda in src/lib/upload-queue.ts (dati) | merged, attesa verifica visiva |
| add-manuale | add.tsx (inline), manual.tsx → redirect | 5 / 0 / 0 | receipt-form condiviso col dettaglio; validazione (dati?) | merged, attesa verifica visiva |
| settings (nav) | src/ui/settings-shell.tsx | 1 / 0 / 0 | — | merged, attesa verifica visiva |
| settings-ai | src/app/(tabs)/settings-ai.tsx | 3 / 2 / 0 | Radio/Checkbox Chrome, Select, Section | merged, attesa verifica visiva |
| settings-usage | src/app/(tabs)/settings-usage.tsx | 2 / 1 / 0 | Select, Section; usage-period.ts (sync-web-lib, dati) | merged, attesa verifica visiva |
| settings-account | src/app/(tabs)/settings-account.tsx | 2 / 0 / 0 | Section, Dialog; expo-sharing per export | merged, attesa verifica visiva |

## Prerequisito fase 4: componenti base mancanti (design-system-architect)
Screen variante auth; Card titolo/descrizione ReactNode + Section con border; Field (height, labelSuffix, hint, error); Select; DateField/datetime stile Chrome; Tabs pieni con icone; Checkbox/Radio Chrome; toast description+action; Progress + barra quota; DataTable + Details; BarList, ChartTooltip, assi comuni, AnimatedNumber; badge stato/sorgente ed etichette web in src/ui.

## Gap residui dopo merge
| Schermata | Differenza | Causa | Priorità |
|---|---|---|---|
| login, register | nessun focus sul primo campo non valido dopo submit | Field non inoltra la ref (components.tsx) | bassa |
| receipt-detail, add-manuale | errore solo su Categoria, Metodo o Data e ora non sposta il focus | Select e DateField non ricevono focus | bassa |
| receipt-detail | refetch ogni 8 min per rinnovare l'URL firmato rimonta il viewer (zoom torna a 1); la web non lo fa | [id].tsx | bassa |

## Da consolidare nei componenti base (design-system-architect, dopo merge dashboard)
- needsAiSettings/suggestsOwnKey: codici AI copiati in add.tsx → errors.ts (livello dati, chiedere).
- Chat: costante cursore recharts #ccc e DURATION grafici → tokens/charts.tsx condivisi.
- Combobox modello (settings-ai): resta in settings-ai finché è usato solo lì.
- Consolidati (refactor base components): Field/Select/DateField ref+focus, Badge/Button colors, Button px/radius, Circle, icona check, ReceiptFormView savedAction/onChange e salva px-6, DialogActions cancelDisabled.
- Codici AI duplicati in add.tsx:48 e receipt/[id].tsx:24 → needsAiSettings/suggestsOwnKey in src/lib/errors.ts (protetto: chiedere).
- Dimensione file in coda visibile solo dopo la preparazione: serve size in PickedFile (livello dati, bassa).
- Dashboard rifiniture (review 8ca7470): evitabilità "su 100" ml-4, gap-x 12, formatNumber, barra h16 r-full segmenti premibili, nota non classificato; evitabilità per mese chip premibili gap4 px10, compact, periodi vuoti; ciambella gap16, righe r-md, bordo 2px; "Senza negozio" in fondo in grigio; previsione media sw1 opacity .6; drag: salto al rilascio da verificare in video; evitabilità senza update ottimistico; colore scorciatoie senza transizione 150ms; quantità "× 2" nel dettaglio; letterali raggi e glow slider.
- Dashboard tabelle: indice evitabilità quota formatShare(…,1) e solo livelli >0; evitabilità per periodo colonna "Indice" e solo livelli presenti (bassa).
