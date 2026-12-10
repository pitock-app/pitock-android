import { guard } from './rcp-guard.mjs';
export default async (page) => { await guard(page); await page.getByRole('button', { name: 'Rilancia estrazione' }).first().click(); await page.waitForTimeout(800); };
