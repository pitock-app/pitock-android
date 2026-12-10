import { guard } from './rcp-guard.mjs';
export default async (page) => { await guard(page); await page.locator('button[aria-label^="Rimuovi"], button[aria-label^="Elimina"]').first().click(); await page.waitForTimeout(1200); await page.getByRole('button', { name: 'Annulla' }).click(); await page.waitForTimeout(800); };
