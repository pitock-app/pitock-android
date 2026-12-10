// Uso: node global.mjs [--route /login]   -> docs/parity/styles/_global.json + docs/parity/assets/**
// Variabili :root/.dark, theme-color, document.fonts, @keyframes, transition/animation usate, font/SVG/img.
import fs from 'node:fs';
import path from 'node:path';
import { args, BASE, PARITY, mkdir, launch, contextOptions, settle, androidFont } from './lib.mjs';

const a = args();
const A = path.join(PARITY, 'assets');
['fonts', 'svg', 'img'].forEach((d) => mkdir(path.join(A, d)));
mkdir(path.join(PARITY, 'styles'));
const routes = String(a.route || '/login,/register').split(',');
const g = { light: {}, dark: {}, themeColor: [], fonts: [], keyframes: {}, transitions: [], animations: [], fontFaces: [] };
const index = { fonts: {}, svg: {}, img: {} };
const fontUrls = new Map();
const browser = await launch();

for (const scheme of ['light', 'dark']) {
  const ctx = await browser.newContext(contextOptions({ colorScheme: scheme, auth: !!a.auth }));
  await androidFont(ctx, a);
  const page = await ctx.newPage();
  const reqs = [];
  page.on('response', (r) => { if (/font|image/.test(r.request().resourceType())) reqs.push(r); });
  for (const route of routes) {
    await page.goto(BASE + route); await settle(page);
    const d = await page.evaluate(() => {
      const vars = (sel) => { const o = {}; for (const ss of document.styleSheets) { let rules; try { rules = ss.cssRules; } catch { continue; }
        const walk = (rs) => { for (const r of rs) { if (r.cssRules && !r.selectorText) walk(r.cssRules);
          if (r.selectorText && r.selectorText.split(',').map(s => s.trim()).includes(sel)) for (const p of r.style) if (p.startsWith('--')) o[p] = r.style.getPropertyValue(p).trim(); } };
        walk(rules); } return o; };
      const kf = {}, ff = [], tr = new Set(), an = new Set();
      for (const ss of document.styleSheets) { let rules; try { rules = ss.cssRules; } catch { continue; }
        const walk = (rs) => { for (const r of rs) { if (r.type === CSSRule.KEYFRAMES_RULE) kf[r.name] = r.cssText;
          else if (r.type === CSSRule.FONT_FACE_RULE) ff.push(r.cssText);
          else if (r.cssRules) walk(r.cssRules); } }; walk(rules); }
      for (const el of document.querySelectorAll('*')) { const cs = getComputedStyle(el);
        if (cs.transitionDuration !== '0s') tr.add(`${cs.transitionProperty} | ${cs.transitionDuration} | ${cs.transitionTimingFunction} | ${cs.transitionDelay}`);
        if (cs.animationName !== 'none') an.add(`${cs.animationName} | ${cs.animationDuration} | ${cs.animationTimingFunction} | ${cs.animationDelay} | ${cs.animationIterationCount}`); }
      const svgs = [...document.querySelectorAll('svg')].map((s) => s.outerHTML);
      return { root: vars(':root'), dark: vars('.dark'), theme: [...document.querySelectorAll('meta[name=theme-color]')].map((m) => m.outerHTML),
        fonts: [...document.fonts].map((f) => ({ family: f.family, weight: f.weight, style: f.style, status: f.status })),
        kf, ff, tr: [...tr], an: [...an], svgs, imgs: [...document.images].map((i) => i.currentSrc) };
    });
    g[scheme] = { root: d.root, dark: d.dark, colors: {} };
    g.themeColor.push({ scheme, route, tags: d.theme });
    Object.assign(g.keyframes, d.kf); g.fontFaces.push(...d.ff);
    g.fonts.push(...d.fonts);
    g.transitions = [...new Set([...g.transitions, ...d.tr])]; g.animations = [...new Set([...g.animations, ...d.an])];
    g.systemFont = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
    d.svgs.forEach((s, i) => { const h = Buffer.from(s).toString('base64url').slice(0, 24) + s.length; const f = `svg/${h}.svg`;
      fs.writeFileSync(path.join(A, f), s); (index.svg[f] ||= []).includes(route) || index.svg[f].push(route); });
  }
  // scarica gli originali (per _next/image prende il parametro url) con una richiesta separata
  for (const r of reqs) { let u = r.url(); const t = r.request().resourceType() === 'font' ? 'fonts' : 'img';
    if (u.includes('/_next/image')) u = new URL(new URL(u).searchParams.get('url'), BASE).href;
    if (fontUrls.has(u)) continue; fontUrls.set(u, 1);
    const res = await ctx.request.get(u); if (!res.ok()) continue;
    const f = `${t}/${path.basename(new URL(u).pathname)}`; fs.writeFileSync(path.join(A, f), await res.body());
    index[t][f] = { url: u, screens: routes }; }
  await ctx.close();
}
g.fonts = [...new Map(g.fonts.map((f) => [JSON.stringify(f), f])).values()];
fs.writeFileSync(path.join(PARITY, 'styles/_global.json'), JSON.stringify(g, null, 1));
fs.writeFileSync(path.join(A, 'index.json'), JSON.stringify(index, null, 1));
await browser.close();
console.log('global ok', Object.keys(g.keyframes).length, 'keyframes;', Object.keys(index.svg).length, 'svg;', Object.keys(index.fonts).length, 'font;', Object.keys(index.img).length, 'img');
