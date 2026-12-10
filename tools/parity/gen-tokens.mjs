// Rigenera src/ui/tokens.ts dai valori della web:
//   docs/parity/styles/_global.json      variabili :root/.dark calcolate da Chrome, keyframes, theme-color
//   docs/parity/styles/*.json            durate ed easing realmente usati (computed transition/animation)
//   ../pitock-web/src/app/globals.css    moltiplicatori dei raggi (@theme inline)
//   ../pitock-web/node_modules/tailwindcss/theme.css   ombre, easing, blur di Tailwind v4
//   ../pitock-web/node_modules/sonner/dist/styles.css  colori dei toast (light/dark, richColors)
// Uso: node tools/parity/gen-tokens.mjs  (dalla root del repo). Self-check: --selftest
import assert from "node:assert/strict";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const WEB = resolve(ROOT, "../pitock-web");
const STYLES = join(ROOT, "docs/parity/styles");
const REM = 16;

// ---------- colori: CIE Lab (D50) di Chrome -> sRGB hex, come da CSS Color 4 ----------
const mul = (m, v) => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const D50_TO_D65 = [
  [0.955473421488075, -0.02309845494876471, 0.06325924320057072],
  [-0.0283697093338637, 1.0099953980813041, 0.021041441191917323],
  [0.012314014864481998, -0.020507649298898964, 1.330365926242124],
];
const XYZ_TO_SRGB = [
  [3.2409699419045226, -1.537383177570094, -0.4986107602930034],
  [-0.9692436362808796, 1.8759675015077202, 0.04155505740717559],
  [0.05563007969699366, -0.20397695888897652, 1.0569715142428786],
];
const gamma = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const hex2 = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0");
export function labToHex(L, a, b) {
  const e = 216 / 24389, k = 24389 / 27;
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const inv = (t) => (t ** 3 > e ? t ** 3 : (116 * t - 16) / k);
  const xyz = [0.3457 / 0.3585 * inv(fx), L > k * e ? fy ** 3 : L / k, (1 - 0.3457 - 0.3585) / 0.3585 * inv(fz)];
  // shortcut: fuori gamut si taglia per canale (clip), come fa Chrome oggi; se Chrome passa al gamut mapping CSS 4 va aggiornato.
  return "#" + mul(XYZ_TO_SRGB, mul(D50_TO_D65, xyz)).map((c) => hex2(gamma(c))).join("");
}
function cssColor(v) {
  const m = /^lab\(([-\d.]+)%? ([-\d.]+) ([-\d.]+)\)$/.exec(v.trim());
  if (m) return labToHex(+m[1], +m[2], +m[3]);
  if (/^#[0-9a-f]{3}$/i.test(v)) return "#" + [...v.slice(1)].map((c) => c + c).join("").toLowerCase();
  return v;
}
// rgb(0 0 0 / 0.1) -> rgba(0,0,0,0.1): forma che il parser colori di RN accetta sempre.
const rgbModern = (s) => s.replace(/rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)\)/g, "rgba($1, $2, $3, $4)");

if (process.argv.includes("--selftest")) {
  // Valori noti: slate-800 #1d293d e emerald-700 #007a55 di Tailwind v4 (lab da _global.json).
  assert.equal(labToHex(16.132, -0.318035, -14.6672), "#1d293d");
  assert.equal(labToHex(44.4871, -41.0396, 11.0361), "#007a55");
  assert.equal(rgbModern("0 1px 2px rgb(0 0 0 / 0.05)"), "0 1px 2px rgba(0, 0, 0, 0.05)");
  console.log("selftest ok");
  process.exit(0);
}

// ---------- input ----------
const g = JSON.parse(readFileSync(join(STYLES, "_global.json"), "utf8"));
const globalsCss = readFileSync(join(WEB, "src/app/globals.css"), "utf8");
const twTheme = readFileSync(join(WEB, "node_modules/tailwindcss/theme.css"), "utf8");
const sonnerCss = readFileSync(join(WEB, "node_modules/sonner/dist/styles.css"), "utf8");

const camel = (s) => s.replace(/^--/, "").replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
const px = (v) => {
  v = v.trim();
  if (v.endsWith("rem")) return parseFloat(v) * REM;
  if (v.endsWith("px")) return parseFloat(v);
  if (v.endsWith("s")) return v.endsWith("ms") ? parseFloat(v) : parseFloat(v) * 1000;
  return parseFloat(v);
};
const calc = (v) => {
  const m = /^calc\(([\d.]+) \/ ([\d.]+)\)$/.exec(v.trim());
  return m ? +m[1] / +m[2] : parseFloat(v);
};

// Colori semantici: tutto ciò che in :root non è scala Tailwind né metrica.
const NOT_COLOR = /^--(color-|spacing|container|text-|font|tracking|leading|radius|animate|blur|aspect|default|shimmer)/;
function semantic(vars) {
  const out = {};
  for (const [k, v] of Object.entries(vars)) if (!NOT_COLOR.test(k)) out[camel(k)] = cssColor(v);
  return out;
}
const light = semantic(g.light.root);
const dark = { ...light, ...semantic(g.light.dark) };
const palette = {};
for (const [k, v] of Object.entries(g.light.root)) if (k.startsWith("--color-")) palette[camel(k.slice(8))] = cssColor(v);

const themeColor = {};
for (const tag of g.themeColor[0].tags) {
  const m = /content="([^"]+)" media="\(prefers-color-scheme: (\w+)\)"/.exec(tag);
  if (m) themeColor[m[2]] = m[1];
}

// Tipografia
const R = g.light.root;
const text = {};
for (const [k, v] of Object.entries(R)) {
  const m = /^--text-(\w+)$/.exec(k);
  if (!m) continue;
  const fontSize = px(v);
  text[m[1]] = { fontSize, lineHeight: +(fontSize * calc(R[`--text-${m[1]}--line-height`])).toFixed(4) };
}
const fontWeight = {}, tracking = {}, leading = {};
for (const [k, v] of Object.entries(R)) {
  if (k.startsWith("--font-weight-")) fontWeight[k.slice(14)] = v;
  if (k.startsWith("--tracking-")) tracking[k.slice(11)] = parseFloat(v); // em
  if (k.startsWith("--leading-")) leading[k.slice(10)] = parseFloat(v);
}

// Raggi: --radius e moltiplicatori di @theme inline in globals.css
const radiusBase = px(R["--radius"]);
const radius = {};
for (const m of globalsCss.matchAll(/--radius-(\w+):\s*(?:calc\(var\(--radius\) \* ([\d.]+)\)|var\(--radius\));/g))
  radius[m[1]] = +(radiusBase * (m[2] ? +m[2] : 1)).toFixed(4);
radius.full = 9999; // rounded-full = calc(infinity * 1px), Chrome lo calcola 3.35544e+07px

// Tailwind theme.css
const twVar = (prefix) => {
  const out = {};
  for (const m of twTheme.matchAll(new RegExp(`--${prefix}-([\\w-]+):\\s*([^;]+);`, "g"))) out[m[1]] = m[2].trim();
  return out;
};
const shadow = Object.fromEntries(Object.entries(twVar("shadow")).map(([k, v]) => [k, rgbModern(v)]));
const blur = Object.fromEntries(Object.entries(twVar("blur")).map(([k, v]) => [k, px(v)]));
blur.DEFAULT = px(/\n\s*--blur:\s*([^;]+);/.exec(twTheme)?.[1] ?? "8px"); // `backdrop-blur` senza suffisso
const bezier = (s) => (/cubic-bezier\(([^)]+)\)/.exec(s)?.[1].split(",").map(Number) ?? null);
const ease = { DEFAULT: bezier(R["--default-transition-timing-function"]), css: [0.25, 0.1, 0.25, 1] };
for (const [k, v] of Object.entries(twVar("ease"))) ease[camel(k)] = bezier(v);

// Durate, delay ed easing realmente presenti nelle schermate catturate.
const durations = new Set([px(R["--default-transition-duration"])]);
const curves = new Map();
for (const f of readdirSync(STYLES)) {
  if (!f.endsWith(".json") || f.startsWith("_")) continue;
  for (const e of JSON.parse(readFileSync(join(STYLES, f), "utf8")).elements ?? []) {
    for (const prop of ["transition", "animation"]) {
      const v = e.styles?.[prop];
      if (!v || v === "all" || v === "none") continue;
      for (const m of v.matchAll(/(?<![\d.])([\d.]+m?s)\b/g)) durations.add(px(m[1]));
      for (const m of v.matchAll(/cubic-bezier\(([^)]+)\)/g)) curves.set(m[1].replace(/\s/g, ""), m[1].split(",").map(Number));
    }
  }
}

// Sonner: variabili per tema, con i --grayN risolti.
function sonnerBlock(selector) {
  const i = sonnerCss.indexOf(selector + " {");
  return sonnerCss.slice(i, sonnerCss.indexOf("}", i));
}
const grays = Object.fromEntries([...sonnerBlock("[data-sonner-toaster]").matchAll(/--(gray\d+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]));
const sonnerTheme = (name) => {
  const out = {};
  for (const m of sonnerBlock(`[data-sonner-toaster][data-sonner-theme='${name}']`).matchAll(/--([\w-]+):\s*([^;]+);/g))
    out[camel(m[1])] = m[2].replace(/var\(--(gray\d+)\)/, (_, k) => grays[k]);
  return out;
};
const toastBase = sonnerBlock("[data-sonner-toast][data-styled='true']");
const sonner = {
  light: sonnerTheme("light"),
  dark: sonnerTheme("dark"),
  radius: px(sonnerBlock("[data-sonner-toaster]").match(/--border-radius:\s*([^;]+);/)[1]),
  shadow: rgbModern(toastBase.match(/box-shadow:\s*([^;]+);/)[1]).replace(/^0px 4px 12px (rgba\([^)]+\))$/, "0 4px 12px $1"),
  padding: px(toastBase.match(/padding:\s*([^;]+);/)[1]),
  fontSize: px(toastBase.match(/font-size:\s*([^;]+);/)[1]),
  gap: px(toastBase.match(/gap:\s*([^;]+);/)[1]),
};
const sonnerJs = readFileSync(join(WEB, "node_modules/sonner/dist/index.mjs"), "utf8");
for (const k of ["VISIBLE_TOASTS_AMOUNT", "MOBILE_VIEWPORT_OFFSET", "TOAST_LIFETIME", "SWIPE_THRESHOLD", "TIME_BEFORE_UNMOUNT"])
  sonner[camel("--" + k.toLowerCase().replace(/_/g, "-"))] = px(sonnerJs.match(new RegExp(`${k} = '?([\\w.]+)'?`))[1]);

sonner.stackGap = px(sonnerJs.match(/\bGAP = (\d+)/)[1]); // distanza tra toast impilati

const tokens = {
  themeColor,
  colors: { light, dark },
  palette,
  sonner,
  spacing: px(R["--spacing"]),
  radius,
  text,
  fontWeight,
  tracking,
  leading,
  lineHeightDefault: 1.5, // preflight Tailwind: html { line-height: 1.5 }
  shadow,
  blur,
  ease,
  curvesSeen: [...curves.values()],
  timesSeen: [...durations].sort((a, b) => a - b),
  keyframes: g.keyframes,
  zIndex: { header: 30, bottomNav: 40, overlay: 50, toast: 999999999 },
  opacity: { disabled: 0.5, pulse: 0.5 },
};

const out = `// GENERATO da tools/parity/gen-tokens.mjs: non modificare a mano.
// Fonti: docs/parity/styles/_global.json, pitock-web globals.css, tailwindcss/theme.css, sonner/styles.css.
// Unità: px CSS = dp RN. tracking in em (usa \`em(tracking.tight, size)\`), ease = parametri cubic-bezier.

export const tokens = ${JSON.stringify(tokens, null, 2)} as const;

export type ColorScheme = "light" | "dark";
export type ColorTokens = { [K in keyof typeof tokens.colors.light]: string };
export type TextSize = keyof typeof tokens.text;

/** letterSpacing CSS in em -> dp RN. */
export const em = (value: number, fontSize: number) => value * fontSize;
/** Unità di spaziatura Tailwind: sp(4) = 16. */
export const sp = (n: number) => n * tokens.spacing;
/** \`color/NN\` di Tailwind (color-mix in oklab con transparent = stesso colore con alpha). */
export function alpha(color: string, a: number) {
  const h = color.replace("#", "");
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h.slice(0, 6);
  const base = h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  return \`rgba(\${r}, \${g}, \${b}, \${+(a * base).toFixed(4)})\`;
}
`;
writeFileSync(join(ROOT, "src/ui/tokens.ts"), out);
console.log("scritto src/ui/tokens.ts:", Object.keys(light).length, "colori,", tokens.timesSeen.length, "tempi,", curves.size, "curve");
