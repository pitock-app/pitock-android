# Inventario schermate (web ↔ Android)

Estrazione con `tools/parity/` (viewport 412x915, DSF 2.625, Roboto come su Chrome Android).
Font: la web usa lo stack di sistema (`--font-sans`), su Android = Roboto di sistema. Nessun webfont, nessun SVG inline (logo PNG), icone lucide-react.
Theme-color: `#f8fafc` light, `#0f172a` dark. API produzione: `https://pitock-api.vercel.app` (coincide con `.env.local`).
Keyframes: dash-grow, dash-draw, land-*, spin, pulse, enter, exit, swipe-out-*, sonner-*. Transizione base 150ms `cubic-bezier(0.4,0,0.2,1)`.

| Gruppo | Web route | Android | Stati catturati | Note |
|---|---|---|---|---|
| auth | /login | src/app/login.tsx | default, errore (mock 400), dark | |
| auth | /register | src/app/register.tsx | default, dark | |

Fuori perimetro (non esistono nell'app Android): `/` landing, `/onboarding`, `/legal`, `/cookie`.
| ricevute | /receipts | src/app/(tabs)/receipts.tsx | default, dark, loading, empty, error, filtri-ricerca, pressed-riga, scroll; video scroll, list-to-detail | filtri sempre visibili (4 select nativi); card `hover:bg-muted/40`, nessuna scala |
| ricevute | /receipts/[id] | src/app/(tabs)/receipt/[id].tsx (+ edit.tsx: il form web è inline nel dettaglio) | default, dark, caricamento, errore-404, form-focus, dialog-elimina(-cancel), dialog-rilancia; video ingresso, dialog | AlertDialog: overlay fade 100ms `bg-black/10` + `backdrop-blur-xs`, content fade+zoom-95 100ms. Cambio route senza animazione |
| riconciliazione | /reconciliation | src/app/(tabs)/accounts.tsx | default, dark, loading, empty, error, form-conto, dialog-elimina-conto, scroll | Sankey recharts, link `transition stroke-opacity 200ms` |
| aggiungi | /add (tab Foto) | src/app/(tabs)/add.tsx | default, dark; video cambio-tab, ingresso | CameraCapture: "Scatta foto" + fallback file |
| aggiungi | /add (tab File) | src/app/(tabs)/add.tsx | default, dark, coda-{elaborazione,pronto,pronto-dark,errore-estrazione,errore-upload,caricamento,duplicato} | stato "in coda" transitorio, non catturato; spinner Loader2 animate-spin |
| aggiungi | /add (tab Manuale) | src/app/(tabs)/receipt/manual.tsx | default, dark, campo-focus, errori-validazione(-dark), riga-aggiunta; video righe | validazione client-side |
| impostazioni | /settings → redirect /settings/ai | src/app/(tabs)/settings.tsx | = settings-ai; video cambio-tab | tab orizzontali (SettingsNav) |
| impostazioni | /settings/ai | src/app/(tabs)/settings-ai.tsx | default, dark, caricamento, errore, campo-focus | |
| impostazioni | /settings/usage | src/app/(tabs)/settings-usage.tsx | default, dark, caricamento, errore (parziale: /v1/usage/calls non mockato) | |
| impostazioni | /settings/account | src/app/(tabs)/settings-account.tsx | default, dark, dialogo-elimina(-dark); video dialogo | nessuna chiamata dati: caricamento/errore = default |
| shell | (in /dashboard) | src/app/(tabs)/_layout.tsx, src/app/_layout.tsx | nav-{dashboard,add,receipts,reconciliation}, nav-dashboard-dark, usermenu-aperto(-dark); video usermenu | "Chiedi" in nav = dialog chat, non rotta; UserMenu base-ui Menu.Popup, 100ms fade+zoom-95 |
| dashboard | /dashboard | src/app/(tabs)/index.tsx | default, dark, caricamento, vuoto, errore, periodo-3mesi, tooltip, card-chiusa, drag, scroll, toast; video ingresso, caricamento, periodo, tooltip, collassa, drag, scroll, toast | layout card solo in localStorage; full ~9890px |
| chat | dialog in (app)/layout | src/ui/chat-dialog.tsx + src/ui/chat-panel.tsx | aperto-vuoto(-dark), scrittura, conversazione(-fine,-dark), caricamento, errore; video apri-chiudi | pannello slide-in-from-left + fade 100ms; "Sto controllando…" animate-pulse |

## Animazioni (dashboard e comuni)
- DashboardSection: fade + slide-in-from-bottom-4 (16px), 700ms, `ease` (default di tw-animate `animate-in`; confermato dal computed `0.7s enter`). Lo stesso `ease` vale per tutti gli `animate-in/out` (hero, highlights, dialog, menu, chat).
- KpiCards hero: fade + slide-in-from-bottom-2 (8px), 500ms. Highlights: fade + slide-in-from-bottom-3, 500ms, delay `i*70ms`, fill both.
- dash-grow (`.dash-bar`): scaleY 0→1 origin bottom, 700ms `cubic-bezier(0.2,0.8,0.2,1)`. dash-draw (`.dash-gauge`): dashoffset 260→0, 1000ms stesso easing.
- AnimatedNumber: 0→valore 900ms, `1-(1-p)^3`.
- `.dash-pill`: transform+box-shadow 200ms ease, pressed/hover translateY -2px. `.dash-cell`: scale 1.12 150ms ease.
- PeriodPicker: slider 500ms `cubic-bezier(0.32,0.72,0,1)`, colori 300ms.
- Dialog/popup/menu: 100ms fade + zoom 95%; overlay `bg-black/10` + backdrop-blur-xs.
- Toast sonner: top-center, richColors, closeButton, default libreria.
- Recharts: animazione disattivata in CategoryPie, AvoidabilityByPeriod, PriceHistory, KpiCards, FrequencyChart; default (~1500ms) negli altri.
- Skeleton animate-pulse; spinner Loader2 animate-spin.

## Sorgenti stati simulati
Mock in `tools/parity/mocks/` (prefissi dash-, rcp-, set-), guard che blocca ogni non-GET verso `/v1` in `tools/parity/interactions/*-guard.mjs`. Maschere dinamiche: `docs/parity/web/{dash,rcp,set}-masks.json`.
