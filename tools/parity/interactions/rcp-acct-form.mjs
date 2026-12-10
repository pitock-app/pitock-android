import { guard } from './rcp-guard.mjs';
export default async (page) => { await guard(page); const i = page.locator('input[list]').first(); await i.click(); await i.fill('Carta di prova'); await page.waitForTimeout(500); };
