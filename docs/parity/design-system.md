# Design system (fondamenta)

Riferimento: pitock-web (Next 16, Tailwind v4, tw-animate-css, base-ui, lucide-react 1.51, sonner). 1px CSS = 1dp.
Token generati, mai scritti a mano:

- `node tools/parity/gen-tokens.mjs` → `src/ui/tokens.ts` (fonti: `_global.json`, `globals.css`, `tailwindcss/theme.css`, `sonner/styles.css` e `index.mjs`, durate e curve viste negli `styles/*.json`). `--selftest` verifica la conversione Lab → sRGB.
- `node tools/parity/gen-icons.mjs` → `src/ui/lucide.ts` (nodi SVG di tutte le icone lucide importate dalla web, più gli alias usati oggi dall'app).

## File

| File | Contenuto |
|---|---|
| `src/ui/tokens.ts` | generato: colori light/dark, palette Tailwind usata, sonner, raggi, testo, pesi, tracking, ombre, blur, ease, tempi visti, keyframes, z-index, opacità; helper `alpha()`, `em()`, `sp()` |
| `src/ui/theme.ts` | `useTheme()` = token del tema corrente + alias storici (`bg`, `text`, `muted`, `soft`, …); `RADIUS`; sincronizza il fondo finestra (expo-system-ui) col theme-color |
| `src/ui/motion.ts` | curve (`BEZIER`, `EASING` per worklet, `CSS_EASING` per le animazioni CSS di Reanimated 4), `DURATION`, `STAGGER`, `animateIn/animateOut`, `PULSE`, `SPIN`, `TRANSITION`, `POPUP_*`, `OVERLAY_*`, `usePresence` |
| `src/ui/components.tsx` | Txt, Label, Screen (`variant="auth"`), useContentInsets, Card, Section, Button, Input, Field, Row, Select, Tabs, Choice, DateField, `chromeDateText`, Checkbox, Radio, Progress, Callout, Details, DataTable, Spinner, Skeleton, Loading, ErrorText, ErrorState, ErrorCard, Line, PageHeader, Badge, Circle, EmptyState, `ring()`, tipo `Focusable` |
| `src/ui/charts.tsx` | AXIS, `niceTicks` (da `ticks.ts`, testato in `tests/ui-ticks.test.ts`), GridLines, YAxisLabels, XAxisLabels, ChartTooltip, BarList, useCountUp, AnimatedNumber; storici Bars, LineChart, Pie |
| `src/ui/badges.tsx` | ReceiptStatusBadge, SourceBadge |
| `src/ui/labels.ts` | etichette di it.ts: CATEGORY_, AVOIDABILITY_, PAYMENT_METHOD_, PROVIDER_, RECEIPT_STATUS_, RECEIPT_SOURCE_, ACCOUNT_KIND_LABEL |
| `src/ui/dialog.tsx` | Dialog (variant `alert` / `dialog`), DialogFooter, DialogActions |
| `src/ui/toast.tsx` | `toast()`, `toast.success/error/info/warning/dismiss`, ToastHost (sonner, pila fino a 3) montato nel layout radice |
| `src/ui/nav.tsx` | Logo, AppHeader (header mobile di AppShell), BottomNav (tabBar) |
| `src/ui/blur.tsx` | `BlurTarget`, `rootBlurTarget`, `sceneBlurTarget(routeKey)`, `Backdrop` (expo-blur), `blurRadiusPx` |
| `src/ui/menu.tsx` | `Menu` (base-ui Menu: Positioner + Popup) |
| `src/ui/chat-dialog.tsx` | `ChatDialog`, `openChat`, `closeChat` (DialogContent di ChatLauncher) |
| `src/ui/chat-panel.tsx` | contenuto della chat (ex tab `chat`), da rifare a cura dello screen-implementer |
| `src/ui/gradient-text.tsx` | `GradientText` (masked-view + `backgroundImage`) |
| `src/ui/color.ts` | `mixOklab(a, b, p)` = `color-mix(in oklab, a p, b)`, verificata sui valori oklab di Chrome |
| `src/ui/icons.tsx` + `lucide.ts` | `<Icon name>` con i nodi lucide esatti |

## Token (valore web → valore RN)

### Colori semantici (`tokens.colors.light/dark`, chiavi camelCase delle variabili CSS)

| CSS | light | dark |
|---|---|---|
| `--background` | #f8fafc | #0f172a |
| `--foreground` | #1e293b | #f1f5f9 |
| `--card` / `--popover` | #ffffff | #1e293b |
| `--primary` / `-foreground` | #1e293b / #f8fafc | #f1f5f9 / #1e293b |
| `--secondary` | #f1f5f9 | #334155 |
| `--muted` / `--muted-foreground` | #f1f5f9 / #475569 | #1e293b / #94a3b8 |
| `--accent` | #f1f5f9 | #334155 |
| `--brand` / `-foreground` | #e8901a / #1e293b | #f0a33a / #0f172a |
| `--destructive` | #b91c1c | #fca5a5 |
| `--border` | #e2e8f0 | #ffffff1a (`rgb(255 255 255 / 10%)`) |
| `--input` | #cbd5e1 | #ffffff26 (15%) |
| `--ring` | #b45309 | #f0a33a |
| `--chart-1..5`, `--series-1..6`, `--avoid-*`, `--saving`, `--increase`, `--sidebar-*` | in `tokens.ts` | in `tokens.ts` |

- `color/NN` di Tailwind (`bg-background/95`, `ring-foreground/10`, `bg-destructive/10`) = `color-mix(in oklab, c NN%, transparent)` = stesso colore con alpha → `alpha(c, 0.NN)`. Per i colori già con alpha (`--input` dark) l'alpha si moltiplica, come in Chrome (0.149 × 0.3 = 0.0447, verificato nei JSON).
- Palette Tailwind usata (`--color-amber-*`, `emerald-*`, `slate-*`, `red-600`, `orange-500`): Chrome la espone in `lab()`; il generatore la converte in sRGB (D50 → Bradford → D65, clip). Es. slate-800 → #1d293d, emerald-700 → #007a55.
- Theme-color: #f8fafc / #0f172a (`tokens.themeColor`).
- Sonner (`tokens.sonner.light/dark`): normal/success/info/warning/error bg, border, text in `hsl()` (RN li accetta); success light = rgb(236,253,243) / rgb(0,138,46), confermato in `dashboard__toast.json`.

### Metriche

| Web | RN |
|---|---|
| `--spacing` .25rem | `sp(n)` = n × 4 |
| `--radius` .625rem; `rounded-sm/md/lg/xl/2xl/3xl/4xl` | 6 / 8 / 10 / 14 / 18 / 22 / 26 (`tokens.radius`) |
| `rounded-full` (Chrome: 3.35544e+07px) | 9999 |
| `text-xs/sm/base/lg/xl/2xl/3xl/4xl` | 12/16, 14/20, 16/24, 18/28, 20/28, 24/32, 30/36, 36/40 (fontSize/lineHeight dp) |
| line-height di default (preflight) | 1.5 × size |
| `leading-none/tight/snug` | 1 / 1.25 / 1.375 × size |
| `tracking-tight/wide` -.025em / .025em | `em(-0.025, size)`: text-2xl → -0.6dp, text-lg → -0.45dp (come nei JSON) |
| `font-normal/medium/semibold/bold` | "400"/"500"/"600"/"700" |
| `shadow-sm` | `0 1px 3px 0 rgba(0,0,0,0.1), 0 1px 2px -1px rgba(0,0,0,0.1)` |
| `shadow-md` | `0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.1)` |
| `shadow-lg` | `0 10px 15px -3px rgba(0,0,0,0.1), 0 4px 6px -4px rgba(0,0,0,0.1)` |
| `ring-1 ring-foreground/10` | `boxShadow: 0 0 0 1px alpha(foreground, .1)` (`ring()`) |
| focus `ring-3 ring-ring/50` | `boxShadow: 0 0 0 3px alpha(ring, .5)` |
| toast sonner | `0 4px 12px rgba(0,0,0,0.1)`, raggio 8, padding 16, font 13, gap 6 |
| `backdrop-blur-xs` / `backdrop-blur` / `-xl` | 4 / 8 / 24 (`tokens.blur`) |
| z-index header / bottom nav / overlay / toaster | 30 / 40 / 50 / 999999999 |
| `disabled:opacity-50`, pulse 50% | 0.5 |

## Font

- La web usa lo stack di sistema: su Chrome Android `system-ui` = **Roboto di sistema** (variabile 100–900). Nessun webfont, quindi **nessun file in `assets/fonts/` né expo-font**: `Txt` lascia `fontFamily` di sistema e usa `fontWeight` numerici (Roboto variabile di Android li rende tutti, niente sintesi).
- `includeFontPadding: false` su ogni testo e input; lineHeight e letterSpacing in dp dai token.
- **Scala del font di sistema: disattivata** (`allowFontScaling={false}` in `Txt`, `Input`). Motivo: il riferimento è catturato con testo al 100% e la web non usa unità che seguono la scala di Android (Tailwind preflight fissa `-webkit-text-size-adjust: 100%`, che spegne il font boosting di Chrome). Punto da verificare sul dispositivo: Chrome recente può applicare la dimensione testo del sistema come zoom pagina (Impostazioni Chrome → Accessibilità); se il verificatore lo conferma, sostituire con lo zoom equivalente.
- Le schermate che usano ancora `<Text>` di RN direttamente devono passare a `Txt`.

## Tema e barre di sistema

- Nessun provider React: la preferenza (`src/lib/preferences.ts`, protetto) chiama `Appearance.setColorScheme`, `useColorScheme()` la segue, `useTheme()` sceglie i token. La web fa lo stesso con next-themes (`system` di default).
- Edge-to-edge (RN 0.88 / SDK 58): barra di stato trasparente; `AppHeader` dipinge l'area della barra col background (= theme-color), come la TWA. `StatusBar style="auto"` nel layout radice segue lo schema.
- Fondo finestra: `app.json` `backgroundColor` #f8fafc, e a runtime `SystemUI.setBackgroundColorAsync(themeColor)` a ogni cambio di schema (listener globale in `theme.ts`, importato dal layout radice, che non è protetto).
- Barra di navigazione: trasparente sopra la BottomNav (che aggiunge `paddingBottom = insets.bottom`, come `pb-[env(safe-area-inset-bottom)]`).

## Effetti difficili: tecnica scelta

| Effetto web | Tecnica RN | Motivo |
|---|---|---|
| Ombre multiple, ring, inset (`shadow-*`, `ring-*`, `.dash-hero` inset) | `boxShadow` nativo di RN 0.88 con le stesse stringhe | supporta liste, spread e `inset`; mai `elevation` |
| `ring-1` delle card/popup | `boxShadow 0 0 0 1px` invece di `border` | il ring sta fuori dal box: misure identiche alla web |
| `backdrop-blur` di header (8px), bottom nav (8px), overlay di dialog/chat (4px) | expo-blur `BlurView` (`dimezisBlurViewSdk31Plus`) sotto il fondo semitrasparente; bersagli: `rootBlurTarget` (navigazione intera, layout radice) per i Modal, `sceneBlurTarget(route.key)` (`screenLayout` delle tab) per header e nav, che non possono stare dentro il proprio bersaglio. Velo della tinta annullato con `intensity` 0.01 e raggio via `blurReductionFactor`; raggio CSS → px fisici con `blurRadiusPx` (sigma Skia, diviso per lo scaleFactor 4 che BlurView 3.1 applica al raggio) | RN non ha backdrop-filter |
| `bg-card/80 backdrop-blur-xl` dentro la pagina | solo `bg-card/80`: il BlurView non può stare nel bersaglio della propria scena; sotto c'è il fondo pagina uniforme, quindi il blur non si vede | |
| Gradienti lineari e radiali (`.dash-hero`, `.dash-pill`, `.land-*`) | `backgroundImage` nativo di RN 0.88 (`linear-gradient`/`radial-gradient` CSS); `rem` → px, `color-mix(… X%, transparent)` → `alpha(c, X)` | nessuna dipendenza; `expo-linear-gradient` non serve |
| Testo in gradiente (`.dash-hero-total`, `background-clip: text`) | `GradientText`: `@react-native-masked-view/masked-view` con il testo come maschera di una View `backgroundImage`; `color-mix` tra colori opachi con `mixOklab` | RN non ha background-clip text |
| Animazioni CSS (tw-animate `animate-in/out`, pulse, spin, dash-grow, dash-draw) | animazioni CSS di Reanimated 4 (`animationName` keyframes, `animationDuration/Delay/FillMode/TimingFunction`) | mappatura 1:1 con gli stessi keyframes e `cubicBezier` |
| Transizioni (`transition-all/colors` 150ms) | transizioni CSS di Reanimated 4 (`TRANSITION.all/colors`) | idem |
| Uscita dei popup (`data-closed:animate-out`) | `usePresence(open, 100)` tiene montato il Modal finché finisce `POPUP_OUT` | RN smonta subito |
| Dialog sopra tutto | RN `Modal` trasparente, `animationType="none"`, `statusBarTranslucent`, `navigationBarTranslucent`, centrato nell'area sicura (il viewport della TWA esclude le barre) | copre header e bottom nav come il portal della web |
| Toast sonner con swipe | Reanimated `withTiming` + `Gesture.Pan` (gesture-handler) | animazione guidata dal dito |
| Icone lucide | `react-native-svg` con i nodi generati da lucide-react 1.51 (stessa versione della web) | path identici; prima alcune erano vecchie (es. landmark) |
| Sankey, grafici recharts | react-native-svg (esistente in `flow.tsx`, `charts.tsx`) | fuori da queste fondamenta |

## Componenti web → RN

| Web | RN | Note |
|---|---|---|
| `ui/button` (variant default/outline/secondary/ghost/destructive/link, size default/xs/sm/lg/icon*) | `Button` (`variant`, `size`, `brand`, `colors {bg, fg}`, `px`, `radius`, `icon`, `iconRight`, `busy`) | pressed = `translate-y-px` con transizione 150ms; nessun hover/ripple; `h-11` → `style={{ height: 44 }}`; `bg-brand text-brand-foreground` → `brand`; altre classi `bg-* text-*` (es. ambra di "Correggi") → `colors` (bordo trasparente, fondo dentro il bordo con margin 1 / r−1 come `bg-clip-padding`); `px-6` → `px={24}`; `rounded-2xl` → `radius`; API storica `title`/`kind` = h-11 |
| `ui/input`, `ui/textarea` | `Input` (`height`, `invalid`, `multiline`) | focus: bordo ring + anello 3px ring/50; invalid: destructive; disabled: opacità .5 e bg input/50 |
| `ui/label` + `components/form/Field` | `Label`, `Field` (`ref` → TextInput, `labelSuffix`, `hint`, `error`, `height`, render prop `children(control)`) | `ref` per il focus sul primo campo invalido come react-hook-form (login, register, ReceiptFormView); gap-1.5; suffisso "(facoltativo)" muted normal a 8 dal label; hint xs muted; errore sm destructive → controllo `invalid`; default Input h-11, auth `height={40}` |
| righe di campi (`grid grid-cols-2 gap-3`, flex-wrap) | `Row` | Field/DateField figli diretti flex-grow 1 base 100 |
| `components/form/NativeSelect` e i `<select>` della dashboard | `Select` (`look` form/card/compact/background, `invalid`, `disabled`) | h-11; testo a padding + 4 (menulist Chrome), freccia 9,1×6 tratto 2 a 4,6 dal bordo; lista = `@react-native-picker/picker` `mode="dialog"` trasparente sopra il campo (selettore di sistema come Chrome); `ref.focus()` come `select.focus()`: chiude la tastiera e centra il campo nello scroll di `Screen` se non è tutto visibile, senza aprire la lista né anello (dopo un tocco Chrome non mostra `:focus-visible`) |
| `Input type="date"` / `"datetime-local"` | `DateField` (`mode`, `intrinsic` = w 172, `look="muted"` per PeriodPicker, `label`) | testo Chrome it-IT "gg/mm/aaaa[, --:--]" → "01/12/2026, 16:01"; icona calendar-picker-indicator 15×15 nera (bianca in dark) a 13,3 dal bordo; selettore di sistema con Imposta/Annulla/Cancella (svuota); datetime = data poi ora; `ref.focus()` come Select |
| `<input type="checkbox">`, `type="radio"` | `Checkbox` (13 default; `size={20} brand`), `Radio` (16, `brand`) | solo disegno, la riga premibile è della schermata; colori catturati: bordo #767676 / dark #858585 su #3b3b3b, accento default #0075ff / dark #99c8ff, segno #fff / dark #3b3b3b; `accent-brand` → segno e anello #3b3b3b; raggio 2, bordo 1, spunta Chromium |
| `ui/card` (+ header/title/description/action/content/footer, size sm) | `Card` (`title` stringa o nodo, `titleStyle`, `description` stringa o nodo/`hint`, `action`, `footer`, `size`) | AuthCard: `titleStyle={{ ...text.xl, fontWeight: "600" }}` |
| `bg-card rounded-xl border p-4` (impostazioni) | `Section` (`gap`, `plain`, `danger`) | bordo vero, non ring; `danger` = border-destructive/40 senza fondo |
| `(auth)/layout` | `Screen variant="auth"` | main min-h viewport (schermo − barre), centrato, gap-8, px-4 py-10, Logo 40, figli max-w-sm (384) |
| box ambra (ExtractionMeta, ExtractionForm) | `Callout` | border amber-600/40, bg amber-50 / dark amber-950/40, testo amber-900 / amber-100, r10 p12 gap8, triangle-alert 16 mt2 |
| `<details>` + `<summary>` | `Details` (`size`, `muted`, `weight`, `minHeight`, `gap`) | triangolo del marker Chrome (lato 0,62em, testo a 1,086em); default = "Dati del grafico" sm muted min-h-11 |
| ChartCard `DataTable` | `DataTable` (`headers`, `rows`, `size`) | th medium py-2 border-b, righe py-1.5 border-b tranne l'ultima, colonne numeriche pl-4 a destra tabular-nums, larghe quanto la cella più larga |
| dashboard `BarList` | `BarList` (`rows`, `limit` 10, `onSelect`) | riga premibile -mx-2 px-2 py-1 r10 bg-muted/60 alla pressione; barra h-2 min 1% chart-1; "Mostra tutti (N)" ghost sm h-11 |
| recharts `Tooltip` + `tooltipStyle` | `ChartTooltip` (`point`, `area`, `label`, `items`) | p10, bordo border, r8, 12/18, righe "nome : valore" py4 nel colore serie; +10 dal punto, ribaltato se esce dall'area; transform 400ms ease mentre attivo |
| recharts XAxis/YAxis/CartesianGrid | `AXIS`, `niceTicks`, `GridLines`, `YAxisLabels`, `XAxisLabels` | tick muted 12, Y largo 56 testo a 48 dy .355em, X a +8 dy .71em, griglia orizzontale border; tacche = getNiceTickValues adaptive di recharts 3.10 |
| `AnimatedNumber` / `useCountUp` | `AnimatedNumber`, `useCountUp` | 900ms, 1-(1-p)^3, da 0 al primo render, un setState per frame come la web; riduci animazioni → valore finale |
| `StatusBadge`, `SourceBadge` (receipts) | `ReceiptStatusBadge`, `SourceBadge` | extracted brand circle-check, failed destructive circle-alert, pending_upload outline cloud-upload, uploaded secondary clock, processing secondary spin; camera/file-text/pen-line outline |
| `ui/badge` | `Badge` (`variant` + `brand`, `colors {bg, fg}`, `icon`, `spin`) | `colors` = classi `bg-* text-*` aggiunte (badge pieni della coda: amber-400/950, emerald-700/white e dark emerald-400/950, destructive/white e dark red-600), bordo 1 trasparente; API storica `kind` (default outline) |
| `ui/tabs` (variant default) | `Tabs` (`icons`, `full`) | variant `line` non usata dall'app; `full` = AddReceiptTabs: lista h-13 (52) w-full, voci flex-1 h 45 min-h-11 px-2 gap-1.5, icone 16 |
| Dialog di ChatLauncher | `ChatDialog` (+ `openChat` dalla nav) | a tutto viewport, slide-in-from-left + fade 100ms, X ghost 44 |
| base-ui `Menu` (UserMenu) | `Menu` (`trigger`, `label`, `items`, `side`, `align`) | sideOffset 6, min-w-52, p-1, rounded-lg, ring + shadow-md, fade + zoom 95% 100ms con origine sull'ancora |
| `.dash-hero-total`, `.land-gradient-text` | `GradientText` | |
| `ui/dialog`, `ui/alert-dialog` | `Dialog` (`variant="dialog"` con X / `"alert"`), `DialogFooter`, `DialogActions` | alert: header centrato, footer colonna invertita (azione sopra, Annulla sotto), entrambi h-11; `cancelDisabled` = `AlertDialogCancel disabled` durante l'attesa (opacità .5, solo DeleteAccountDialog nella web) |
| `ui/skeleton` | `Skeleton` | bg-muted, rounded-md, animate-pulse (nessuno shimmer: `--shimmer-angle` arriva da shadcn/tailwind.css ma non è usato) |
| `ui/progress`, PlatformQuotaBar | `Progress` (`value` 0-100, `quota` ok/exhausted) | track h-1 bg-muted rounded-full, indicatore bg-primary transition-all 150ms; quota h-2, indicatore rounded-full brand / destructive senza transizione |
| `Loader2 animate-spin` | `Spinner` | |
| `(app)/loading.tsx` | `Loading` | skeleton 192×32, 288×16, 2 × h-40 rounded-xl, gap-4 |
| `layout/PageHeader` | `PageHeader` (`actions`) | il `mb-6` è il `gap` (24) di `Screen` |
| `layout/EmptyState`, `layout/ErrorState` | `EmptyState`, `ErrorState` (`ErrorCard` storico) | |
| `span.size-12.rounded-full` con icona `size-6` (EmptyState, ErrorState, FileDropzone) | `Circle` (`icon`, `bg`, `fg`) | default bg-muted text-muted-foreground; ErrorState destructive/10 + destructive |
| `ManualEntryForm`, `ExtractionForm` | `ReceiptFormView` (`mode`, `savedAction`, `onChange`) | salva `bg-brand h-11 px-6`, icona Save ed errore con triangle-alert solo in edit; `savedAction` = azione del toast ("Apri scontrino"); `onChange` = evento `change` del form (modifiche dei campi, non righe aggiunte/tolte né "Calcola totale") |
| `layout/Logo` | `Logo` | PNG in `assets/` |
| `AppShell` header mobile | `AppHeader` (header delle Tabs) | |
| `AppShell` `<main>` + `layout/SiteFooter` | `Screen` (main alto almeno il viewport + `SiteFooter` nello stesso scroll) / `useContentInsets()` | pt-6, px max(16, safe-area), pb 96 + safe-area; footer border-t, px-5 py-4, gap-y-2 gap-x-6, logo 24, link Privacy/Cookie/Termini (aperti sul sito) e © anno; nella shell pb 64 + safe-area. Fuori dalla shell la barra di stato è padding fuori dallo scroll |
| `layout/BottomNav` + ChatLauncher bottom | `BottomNav` (tabBar) | assoluta sopra il contenuto; attiva anche sulle sottorotte (`receipt/[id]`, `receipt/edit` → Scontrini; `receipt/manual` → Aggiungi); "Chiedi" apre `ChatDialog` |
| `AppShell` header sticky | `AppHeader` con `headerTransparent` | il contenuto scorre sotto; `Screen`/`useContentInsets` aggiungono insets.top + 56 dentro la shell (`ShellContext`) |
| `UserMenu compact`, `ThemeToggle` | `UserMenu`, `ThemeToggle` in `(tabs)/_layout.tsx` | menu con Provider AI / Consumo token / Account |
| `Toaster` sonner | `toast` / `ToastHost` | pila compressa di sonner (fino a 3, -5% di scala e +14dp ciascuno); opzioni `{ description, action: { label, onClick } }`: descrizione 13 line-height 1.4 (#3f3f3f / dark hsl(0,0%,91%), con richColors il colore del tipo), azione h24 px8 r4 12 medium con colori normal invertiti, chiude il toast |

## Animazioni

Nessuna spring nella web (niente framer-motion): tutto è CSS con durata ed easing. `ease` senza parametri = `cubic-bezier(0.25, 0.1, 0.25, 1)`.

| Dove | Proprietà | Durata | Delay | Easing | RN |
|---|---|---|---|---|---|
| Transizioni Tailwind (`transition`, `-all`, `-colors`) | colore, sfondo, bordo / tutto | 150ms | 0 | cubic-bezier(0.4, 0, 0.2, 1) | `TRANSITION.*` |
| Button pressed | translateY 1px | 150ms | 0 | (0.4, 0, 0.2, 1) | `Button` |
| Dialog, AlertDialog, Menu: overlay | opacity 0→1 / 1→0 | 100ms | 0 | ease | `OVERLAY_IN/OUT` |
| Dialog, AlertDialog, Menu: contenuto | opacity + scale .95→1 / 1→.95 | 100ms | 0 | ease | `POPUP_IN/OUT` |
| Chat (pannello) | slide-in-from-left 100% + fade | 100ms | 0 | ease | `animateIn({ duration: 100, x: -width })` |
| DashboardSection | fade + translateY 16→0 | 700ms | 0 | **ease** (computed `0.7s enter`; corregge "da confermare" dell'inventario) | `animateIn({ duration: 700, y: 16 })` |
| KpiCards hero | fade + translateY 8→0 | 500ms | 0 | ease | `animateIn({ duration: 500, y: 8 })` |
| Highlights (.dash-pill) | fade + translateY 12→0, fill both | 500ms | i × 70ms | ease | `animateIn({ duration: 500, y: 12, delay: stagger(i), fill: "both" })` |
| .dash-pill pressed | translateY -2px, box-shadow | 200ms | 0 | ease | `transitionDuration: 200` + `CSS_EASING.css` |
| .dash-cell pressed | scale 1.12 | 150ms | 0 | ease | idem |
| .dash-bar | scaleY 0→1, origine in basso | 700ms | 0 | (0.2, 0.8, 0.2, 1), both | keyframes + `CSS_EASING.dash` |
| .dash-gauge | stroke-dashoffset 260→0 | 1000ms | 0 | (0.2, 0.8, 0.2, 1), both | Animated SVG props + `EASING.dash` |
| AnimatedNumber | 0→valore | 900ms | 0 | 1-(1-p)^3 | `useCountUp` (requestAnimationFrame come la web, `DURATION.count`) |
| Tooltip recharts | transform tra due posizioni attive | 400ms | 0 | ease | `ChartTooltip` (`DURATION.tooltip`) |
| PeriodPicker slider / pillola | left, width, scale, opacity, shadow | 500ms | 0 | (0.32, 0.72, 0, 1) | `CSS_EASING.period` |
| PeriodPicker colori | colori | 300ms | 0 | (0.4, 0, 0.2, 1) | |
| Sankey link | stroke-opacity | 200ms | 0 | (0.4, 0, 0.2, 1) | |
| Chevron (collassa) | transform | 150ms | 0 | (0.4, 0, 0.2, 1) | |
| Skeleton, "Sto controllando…" | opacity 1→.5→1, infinito | 2000ms | 0 | (0.4, 0, 0.6, 1) | `PULSE` |
| Loader2 | rotate 360°, infinito | 1000ms | 0 | linear | `SPIN` |
| Toast ingresso | translateY -100%→0, opacity 0→1 | 400ms | 0 | ease | `ToastView` |
| Toast uscita | translateY →-100%, opacity →0 (smontato dopo 200ms) | 400ms | 0 | ease | `ToastView` |
| Toast swipe-out-up | translateY −100%, opacity →0 | 200ms | 0 | ease-out CSS (0, 0, 0.58, 1) | `ToastView`, soglia 45px o 0.11px/ms |
| Toast durata | — | 4000ms | | | `tokens.sonner.toastLifetime` |
| Recharts (grafici non disattivati) | default libreria | ~1500ms | | ease | da fare nei grafici |
| `prefers-reduced-motion` | dash-bar, dash-gauge, hover: nessuna animazione | | | | da rispettare con `useReducedMotion()` di Reanimated |

## Transizioni di navigazione e struttura

- Web: cambio route senza animazione (App Router, nessuna View Transition).
- Stack radice (`src/app/_layout.tsx`): `headerShown: false`, `animation: "none"`; contiene solo `(tabs)`, login, register, auth/callback.
- Shell (`src/app/(tabs)/_layout.tsx`): Tabs con `animation: "none"`, `backBehavior: "history"`, header e tabBar personalizzati. Dettaglio, modifica e inserimento manuale dello scontrino stanno nella shell (`(tabs)/receipt/*`, nascosti dalla barra) come `/receipts/[id]` nella web: header e nav visibili, voce attiva Scontrini (Aggiungi per il manuale). URL invariati (`pitock://receipt/<id>`). Le scene `receipt/*` si rimontano quando cambiano i parametri.
- Tocco su una voce della nav non attiva: la scena si rimonta e riparte dall'alto (nuova navigazione come nella web); sulla voce attiva lo scroll torna in cima senza animazione (`useScrollToTopOnTabPress`, per ScrollView e FlatList). "Indietro" conserva lo stato. Il logo dell'header (`goHome`) fa lo stesso con la Dashboard, senza feedback al tocco.
- Chat: non è più una rotta; `ChatDialog` è montato nella shell e si apre da "Chiedi".
- Toaster unico nel layout radice. Limite: un RN `Modal` aperto (dialog, chat, menu) sta sopra i toast, mentre nella web il toaster è sopra tutto.

## Punti aperti

1. Font scaling disattivato (decisione confermata).
2. Barra di navigazione Android: colore delle icone al cambio tema manuale da verificare (visual-verifier); se non segue lo schema serve `expo-navigation-bar` o `androidNavigationBar` in app.json.
3. Overscroll: `overScrollMode="never"` in `Screen`; il pull-to-refresh di Chrome ha uno spinner diverso da `RefreshControl`.
4. Raggio del blur: formula sigma Skia diviso 4 (BlurView 3.1 `applyBlur` moltiplica per lo scaleFactor); da confermare sul dispositivo (`blurRadiusPx`).
5. Toast sopra i Modal (vedi sopra).
6. Contenuto della chat (`chat-panel.tsx`) da rifare sulla web: ha ancora intestazione e stili della vecchia tab.
