// Legge (GET) la lista scontrini e i conti, stampa id e struttura chiavi (non i valori sensibili).
import fs from 'node:fs';
import { BASE, launch, contextOptions } from './lib.mjs';
const b = await launch(); const ctx = await b.newContext(contextOptions({ auth: true }));
const page = await ctx.newPage(); const seen = [];
page.on('response', async (r) => { const u = r.url(); if (/\/v1\//.test(u) && r.request().method()==='GET') { try { seen.push({ u: u.replace(/^https?:\/\/[^/]+/, '<api>'), s: r.status(), j: await r.json() }); } catch {} } });
for (const p of ['/receipts', '/reconciliation']) { await page.goto(BASE + p); await page.waitForLoadState('networkidle'); console.log(p, '->', page.url().replace(BASE,'')); }
for (const s of seen) console.log(s.s, s.u, JSON.stringify(s.j).slice(0, 700).replace(/"(merchant|name|description)":"[^"]*"/g,'"$1":"…"'));
fs.writeFileSync(process.env.TMPOUT, JSON.stringify(seen));
await b.close();
