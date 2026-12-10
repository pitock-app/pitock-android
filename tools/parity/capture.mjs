// Uso: node capture.mjs --route /login --name login --state default [--scheme light|dark] [--auth]
//   [--mock mocks.json] [--interact script.mjs] [--video nome] [--source "file1,file2"] [--dsf 2.625]
// mocks.json: {"**/auth/v1/token*": {"status":400,"body":{...},"delay":0,"hang":false}}
// script.mjs: export default async (page) => {...}  (eseguito prima degli screenshot)
import fs from 'node:fs';
import path from 'node:path';
import { args, BASE, PARITY, mkdir, launch, contextOptions, applyMocks, settle, androidFont } from './lib.mjs';

const a = args();
const { route = '/', name, state = 'default', scheme = 'light' } = a;
if (!name) throw new Error('--name obbligatorio');
const tag = `${name}__${state}`;
const web = path.join(PARITY, 'web'), styles = path.join(PARITY, 'styles'), vdir = path.join(PARITY, 'video');
[web, styles, vdir].forEach(mkdir);

const PROPS = ['font-family','font-size','font-weight','font-style','line-height','letter-spacing','text-transform','text-align','color','background-color','background-image','border-top','border-right','border-bottom','border-left','border-radius','box-shadow','opacity','padding','margin','gap','display','flex-direction','flex-wrap','flex-grow','flex-shrink','flex-basis','align-items','justify-content','position','backdrop-filter','filter','transform','transition','animation','z-index','overflow','outline','cursor'];

const browser = await launch();
const tmpVideo = a.video ? path.join(vdir, '.tmp-' + tag) : undefined;
const ctx = await browser.newContext(contextOptions({ dsf: a.dsf, colorScheme: scheme, auth: !!a.auth, video: tmpVideo }));
await androidFont(ctx, a);
const page = await ctx.newPage();
if (a.mock) await applyMocks(page, JSON.parse(fs.readFileSync(a.mock, 'utf8')));
await page.goto(BASE + route);
await settle(page);
if (a.interact) await (await import(path.resolve(a.interact))).default(page);
await settle(page);
await page.addStyleTag({ content: '*{caret-color:transparent!important}' });

await page.screenshot({ path: path.join(web, `${tag}.png`) });
await page.screenshot({ path: path.join(web, `${tag}_full.png`), fullPage: true });

const data = await page.evaluate((PROPS) => {
  const sel = (el) => {
    if (el.id) return '#' + CSS.escape(el.id);
    const p = []; for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const i = [...e.parentElement.children].indexOf(e) + 1;
      p.unshift(`${e.tagName.toLowerCase()}:nth-child(${i})`);
    } return 'html>' + p.join('>');
  };
  const out = [];
  for (const el of document.querySelectorAll('body, body *')) {
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    if (cs.display === 'none' || cs.visibility === 'hidden' || (r.width === 0 && r.height === 0)) continue;
    const s = {}; for (const p of PROPS) s[p] = cs.getPropertyValue(p);
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim();
    out.push({
      selector: sel(el), tag: el.tagName.toLowerCase(), classes: el.getAttribute('class') || '', text: own,
      bbox: { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height }, styles: s,
      interactive: el.matches('a,button,input,select,textarea,[role=button],[tabindex]:not([tabindex="-1"])'),
      pseudoBefore: cs.getPropertyValue('content') !== 'normal' ? undefined : undefined,
    });
  }
  return out;
}, PROPS);

// pseudo-stati :active e :focus-visible via CDP sugli elementi interattivi
const cdp = await ctx.newCDPSession(page);
await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
const interactive = data.filter((d) => d.interactive);
for (const d of interactive) {
  try {
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: d.selector.replace(/^html>/, 'html > ').replace(/>/g, ' > ') });
    if (!nodeId) continue;
    d.pseudo = {};
    for (const ps of ['active', 'focus-visible']) {
      await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [ps] });
      const { result } = await cdp.send('Runtime.evaluate', {
        expression: `(()=>{const el=document.querySelector(${JSON.stringify(d.selector)});if(!el)return null;const cs=getComputedStyle(el);const o={};for(const p of ${JSON.stringify(PROPS)})o[p]=cs.getPropertyValue(p);return o})()`, returnByValue: true });
      const v = result.value;
      if (v) d.pseudo[ps] = Object.fromEntries(Object.entries(v).filter(([k, x]) => x !== d.styles[k]));
      await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
    }
  } catch { /* elemento non raggiungibile da CDP: ignora */ }
}
data.forEach((d) => { delete d.pseudoBefore; });

fs.writeFileSync(path.join(styles, `${tag}.json`), JSON.stringify({
  route, name, state, colorScheme: scheme, viewport: '412x915', dsf: Number(a.dsf || 2.625),
  source: a.source ? String(a.source).split(',') : [], elements: data,
}, null, 1));

await ctx.close();
if (tmpVideo) {
  const f = fs.readdirSync(tmpVideo).find((x) => x.endsWith('.webm'));
  if (f) fs.renameSync(path.join(tmpVideo, f), path.join(vdir, `${a.video === true ? tag : a.video}.webm`));
  fs.rmSync(tmpVideo, { recursive: true, force: true });
}
await browser.close();
console.log(`ok ${tag}: ${data.length} elementi`);
