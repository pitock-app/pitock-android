import { args, BASE, launch, contextOptions } from './lib.mjs';
const a = args(); const b = await launch();
const ctx = await b.newContext(contextOptions({ auth: true })); const p = await ctx.newPage();
p.on('request', r => { if (!r.url().startsWith(BASE)) console.log(r.method(), new URL(r.url()).origin.replace(/[a-z0-9]{15,}/,'<id>'), new URL(r.url()).pathname); });
for (const r of a.routes.split(',')) { await p.goto(BASE + r); await p.waitForLoadState('networkidle'); console.log('->', r, new URL(p.url()).pathname); }
await b.close();
