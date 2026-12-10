import { guard } from './rcp-guard.mjs';
export default async (page) => { await guard(page); await page.waitForTimeout(800); await page.locator('[data-testid=receipt-card] a').first().click(); await page.waitForTimeout(2000); await page.goBack(); await page.waitForTimeout(1500); };
