# tools/parity

Setup: `pnpm install && pnpm exec playwright install chromium`. Env: `PITOCK_WEB_URL`, `PITOCK_WEB_EMAIL`, `PITOCK_WEB_PASSWORD` (mai stampate).
Contesto: 412x915, dsf 2.625, isMobile, hasTouch, it-IT, Europe/Rome. Output in `docs/parity/`.

- `node login.mjs` salva `.auth/state.json` (gitignored). Le schermate protette usano `--auth`.
- `node capture.mjs --route /login --name login --state default [--scheme dark] [--auth] [--mock f.json] [--interact s.mjs] [--video [nome]] [--source "file,file"] [--dsf N]`
  produce `web/<name>__<state>{,_full}.png`, `styles/<name>__<state>.json` (bbox, testo, computed style, `pseudo.active`/`pseudo.focus-visible` come differenze, campo `source`), video opzionale in `video/`.
  - mock: `{"<glob o /regex/>": {"status":500,"body":{},"delay":0,"hang":false}}` (vedi `mocks/`).
  - interact: modulo con `export default async (page) => {}`; solo azioni reversibili.
- `node global.mjs [--route /login,/register] [--auth]` scrive `styles/_global.json` (variabili :root/.dark, theme-color, fonts, @keyframes, transition/animation) e scarica font/img/SVG inline in `assets/` con `index.json`.
- `node pixelmatch.mjs a.png b.png diff.png [--masks m.json] [--threshold 0.1]` stampa % pixel diversi; `--selftest`. Maschere: `[[x,y,w,h],...]` in px immagine.

Font Android: di default `capture.mjs` e `global.mjs` iniettano Roboto variabile (`fonts/Roboto-VF.ttf`, da google/fonts) ridefinendo `--font-sans`, perche' Chrome Android risolve `system-ui` in Roboto e headless Linux in Noto Sans. `--no-android-font` la disattiva. Chromium parte con `--font-render-hinting=none` come Chrome Android (subpixel, nessun hinting): senza, headless Linux arrotonda gli avanzamenti dei glifi al px CSS e il testo risulta piu' stretto dell'app. Gli stili catturati riportano quindi `Roboto`.
- `node gen-tokens.mjs [--selftest]` rigenera `src/ui/tokens.ts` da `styles/_global.json`, globals.css, Tailwind e sonner della web; `node gen-icons.mjs` rigenera `src/ui/lucide.ts` dalle icone lucide importate dalla web.
