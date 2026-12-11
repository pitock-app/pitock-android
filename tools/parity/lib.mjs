import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const PARITY = path.join(ROOT, 'docs/parity');
export const STATE = path.join(path.dirname(fileURLToPath(import.meta.url)), '.auth/state.json');
export const BASE = (process.env.PITOCK_WEB_URL || '').replace(/\/$/, '');

export function args() {
  const o = {};
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) {
    if (a[i].startsWith('--')) {
      const k = a[i].slice(2);
      o[k] = a[i + 1] === undefined || a[i + 1].startsWith('--') ? true : a[++i];
    }
  }
  return o;
}
export const mkdir = (p) => fs.mkdirSync(p, { recursive: true });

export function contextOptions({ dsf = 2.625, colorScheme = 'light', auth = false, video } = {}) {
  return {
    viewport: { width: 412, height: 915 },
    deviceScaleFactor: Number(dsf),
    isMobile: true,
    hasTouch: true,
    locale: 'it-IT',
    timezoneId: 'Europe/Rome',
    colorScheme,
    reducedMotion: 'no-preference',
    ...(auth && fs.existsSync(STATE) ? { storageState: STATE } : {}),
    ...(video ? { recordVideo: { dir: video, size: { width: 412, height: 915 } } } : {}),
  };
}

export async function launch() {
  if (!BASE) throw new Error('PITOCK_WEB_URL non impostata');
  // Chrome Android non applica hinting (posizionamento subpixel); headless Linux di default si'
  // e arrotonda ogni avanzamento di glifo al px CSS: testo ~1-2% piu' stretto e a capo diversi.
  return chromium.launch({ args: ['--font-render-hinting=none'] });
}

/** mock: { "<glob o /regex/>": { status, body, delay, hang } } */
export async function applyMocks(page, mocks) {
  for (const [pat, m] of Object.entries(mocks || {})) {
    const url = pat.startsWith('/') && pat.endsWith('/') ? new RegExp(pat.slice(1, -1)) : pat;
    await page.route(url, async (route) => {
      if (m.hang) return; // richiesta tenuta in sospeso
      if (m.delay) await new Promise((r) => setTimeout(r, m.delay));
      await route.fulfill({
        status: m.status ?? 200,
        contentType: m.contentType || 'application/json',
        headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', ...(m.headers || {}) },
        body: typeof m.body === 'string' ? m.body : JSON.stringify(m.body ?? {}),
      });
    });
  }
}

export async function settle(page) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(600);
}

/** Emulazione font Android: Chrome Android risolve ui-sans-serif/system-ui in Roboto, headless Linux in Noto Sans.
 *  Roboto variabile in fonts/Roboto-VF.ttf, ridefinisce --font-sans (il monospace resta intatto). Disattiva: --no-android-font */
export async function androidFont(ctx, a = {}) {
  if (a['no-android-font']) return;
  const b64 = fs.readFileSync(path.join(path.dirname(STATE), '../fonts/Roboto-VF.ttf')).toString('base64');
  const css = `@font-face{font-family:"Roboto";font-weight:100 900;font-stretch:75% 100%;src:url(data:font/ttf;base64,${b64}) format("truetype")}:root,.dark{--font-sans:"Roboto",sans-serif!important}html,body,button,input,select,textarea{font-family:"Roboto",sans-serif!important}`;
  await ctx.addInitScript((css) => {
    const add = () => { const s = document.createElement('style'); s.textContent = css; document.documentElement.appendChild(s); };
    if (document.documentElement) add(); else document.addEventListener('DOMContentLoaded', add);
  }, css);
}
