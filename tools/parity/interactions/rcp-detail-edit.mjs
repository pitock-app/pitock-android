import { guard } from './rcp-guard.mjs';
export default async (page) => { await guard(page); await page.locator('section[aria-labelledby=extraction-title] input').first().click(); await page.waitForTimeout(400); };
