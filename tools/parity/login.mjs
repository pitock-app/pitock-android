// Uso: node login.mjs   (usa PITOCK_WEB_URL/EMAIL/PASSWORD, salva .auth/state.json)
import path from 'node:path';
import { BASE, STATE, mkdir, launch, contextOptions } from './lib.mjs';
const { PITOCK_WEB_EMAIL: email, PITOCK_WEB_PASSWORD: pw } = process.env;
if (!email || !pw) throw new Error('credenziali mancanti nelle variabili d\'ambiente');
const b = await launch();
const ctx = await b.newContext(contextOptions());
const page = await ctx.newPage();
await page.goto(BASE + '/login');
await page.fill('input[type=email]', email);
await page.fill('input[type=password]', pw);
await page.click('button[type=submit]');
await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30000 });
mkdir(path.dirname(STATE));
await ctx.storageState({ path: STATE });
await b.close();
console.log('login ok, stato salvato');
