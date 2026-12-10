# pitock-android: progetto di parità visiva

Regole comuni per la sessione principale (orchestratore) e per tutti i subagent in `.claude/agents/`.

## Obiettivo

L'app Android di questo repository (React Native + Expo, TypeScript, expo-router) deve essere **visivamente e nel comportamento identica** alla web app https://pitock-web.vercel.app/ (URL anche in `$PITOCK_WEB_URL`). Deve sembrare la web app dentro una TWA, ma fatta con componenti nativi: stessi font, colori, ombre, gradienti, blur, bordi, icone, immagini, spaziature, animazioni, transizioni, feedback al tocco, scroll e gestione della tastiera. Messe una accanto all'altra, le due app non devono essere distinguibili.

La web app è il riferimento e ha sempre ragione: ogni differenza è un bug dell'app Android. Niente pattern Material o Android (ripple, header nativi, transizioni di sistema, font di sistema) se la web non li usa.

Il backend e la logica dati non si toccano.

## Cosa non toccare

- `../pitock-api`: mai.
- `../pitock-web`: solo lettura.
- I percorsi elencati in `docs/parity/protected-paths.txt` (client API, `openapi/`, tipi generati, auth, sessione, store, servizi, logica di business, `package.json`, file `.env*` versionati, l'infrastruttura `.claude/`). L'hook `.claude/hooks/guard-protected.sh` blocca Edit e Write su questi percorsi e su tutto ciò che sta fuori dal repo e dai suoi worktree.
- Aggirare l'hook con Bash (`sed -i`, `cat >`, `cp`, `git checkout` su file protetti) è vietato quanto un Edit.

Si lavora solo sul livello di presentazione: componenti, stili, tema, font, asset, animazioni, navigazione visiva, gesture (in pratica `src/ui/**`, `src/app/**`, `assets/**`, `app.json` per barre di sistema e splash). Se serve toccare il livello dati, anche solo per una riga: fermarsi e riferire all'orchestratore con file, motivo e modifica proposta. Le nuove dipendenze le aggiunge solo l'orchestratore.

## Dati reali

L'account web contiene dati reali.

- Solo letture e azioni reversibili. Mai eliminare o modificare dati esistenti, caricare scontrini, inviare messaggi in chat, generare notifiche, cambiare impostazioni o preferenze.
- Gli stati vuoto, errore e caricamento si ottengono con `page.route` di Playwright sulla web e con mock locali sull'app, mai creando dati veri. In alternativa, solo per la web, la modalità mock di pitock-web in locale (`NEXT_PUBLIC_API_MOCKING=true`, vedi `../pitock-web/docs/mock-mode.md`).
- Le credenziali si leggono **solo** da `$PITOCK_WEB_EMAIL` e `$PITOCK_WEB_PASSWORD` (definite in `.claude/settings.local.json`, non versionato). Non scriverle mai in file, script, log, screenshot annotati, commit o report.
- `EXPO_PUBLIC_API_URL` va nel file env locale dell'app (`.env.local`, non versionato) con lo stesso URL che la web usa in produzione, ricavato dalle network request della web.

## Fonti di verità, in ordine

1. Il sorgente di pitock-web in `../pitock-web` (Next.js + Tailwind): `src/app/globals.css`, configurazione Tailwind/tema, `components.json`, componenti in `src/components` e `src/features`, font, librerie di animazione (framer-motion o altre), `docs/i18n-and-design.md`.
2. La web live, tramite `getComputedStyle`, `document.fonts`, regole `@keyframes`, `transition`, SVG e asset scaricati.
3. Gli screenshot, solo per conferma.

## Regole di fedeltà

- **Viewport**: web a 412x915 CSS px; 1px CSS = 1dp RN. Si copiano i valori esatti, senza arrotondare.
- **Font**: gli stessi file della web (famiglia, pesi, stili), caricati con `expo-font`, un file per ogni peso: Android non sintetizza i pesi. `letterSpacing` e `lineHeight` esatti (in RN `letterSpacing` è in dp, non in em: convertire), `includeFontPadding: false`, nessun ridimensionamento di sistema (`allowFontScaling`/`maxFontSizeMultiplier`) se la web non lo applica.
- **Token**: un solo file di token generato dai valori web: colori, opacità, raggi, ombre, spaziature, z-index, durate, easing. Dark mode identico, se la web lo ha. Barre di stato e navigazione edge-to-edge, con i colori di `theme-color` e del background della web.
- **Ombre**: `boxShadow` di RN (supportato da questa versione di RN, anche multiplo e inset); se non basta, Skia o `react-native-shadow-2`. Mai solo `elevation`.
- **Gradienti, blur e mask**: `expo-linear-gradient`, `expo-blur`, `@shopify/react-native-skia`.
- **Icone e immagini**: gli stessi SVG (`react-native-svg`) e gli stessi asset della web. Nessuna libreria di icone "simile".
- **Animazioni**: `react-native-reanimated` con le stesse durate e gli stessi delay; `cubic-bezier(a,b,c,d)` diventa `Easing.bezier(a,b,c,d)`; le spring di framer-motion diventano spring con gli stessi stiffness, damping e mass; stessi stagger, skeleton e shimmer.
- **Interazioni**: stati pressed e focus come sulla web (scale, opacità, colore); gesture con `react-native-gesture-handler`; niente ripple (`android_ripple`) né overscroll glow (`overScrollMode="never"`) se la web non li ha.
- **Navigazione**: le transizioni tra schermate sono quelle della web, non quelle di default dello stack.
- **Testi**: identici alla web, incluse maiuscole, troncamenti e formati di data e numero.

## Risorse (l'emulatore consuma molta RAM)

- Prima si controlla `adb devices`: se c'è un telefono fisico si usa quello.
- Altrimenti un solo emulatore, avviato solo per la verifica: `emulator -avd <avd> -no-window -no-snapshot -no-boot-anim -memory 2048 -gpu swiftshader_indirect`, configurato a 412dp di larghezza (es. 1080x2400 a 420dpi, quindi `deviceScaleFactor` 2.625 sulla web) e spento con `adb emu kill` a fine sessione.
- Solo il subagent `visual-verifier` usa il dispositivo. Durante lo sviluppo bastano type check (`pnpm typecheck`) e lint (non ancora configurato nell'app: se serve, va chiesto all'orchestratore).
- Deep link dell'app: schema `pitock://` (expo-router), es. `adb shell am start -a android.intent.action.VIEW -d "pitock://receipts" app.pitock`.

## Strumenti condivisi

Gli script Playwright e pixelmatch stanno in `tools/parity/`, con un proprio `package.json` separato da quello dell'app (`cd tools/parity && pnpm install`). Gli script leggono URL e credenziali dalle variabili d'ambiente e non le stampano.

## Output

Tutto va in `docs/parity/`:

- `web/` e `android/`: screenshot, nominati `<schermata>__<stato>.png` (stesso nome sui due lati);
- `diff/`: immagini di differenza, stesso nome;
- `video/`: video di animazioni e transizioni;
- `styles/`: stili calcolati in JSON, `<schermata>__<stato>.json`;
- `assets/`: font, SVG e immagini scaricati dalla web;
- `inventory.md`, `design-system.md`, `gaps.md` (stato condiviso del progetto), `report.md`.

`web/`, `android/`, `diff/` e `video/` non sono versionati. I subagent che lavorano in un worktree leggono e scrivono `docs/parity/` usando il percorso assoluto del repo principale (`$(git rev-parse --path-format=absolute --git-common-dir)/..`).

## Worktree

`screen-implementer` lavora in un worktree git. Lì `node_modules` e `.env.local` non esistono: se mancano, collegarli con un symlink dal repo principale prima del type check. Mai committare i symlink. Nel worktree usare `npx tsc --noEmit` e `npx vitest run --dir tests`, non `pnpm typecheck`/`pnpm test`: pnpm 12 esegue un install prima dello script e, attraverso il symlink, modifica il `node_modules` del repo principale.
