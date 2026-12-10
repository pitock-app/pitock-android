import { guard } from './rcp-guard.mjs';
export default async (page) => { await guard(page); await page.click('#filter-q'); await page.fill('#filter-q', 'ikea'); await page.waitForTimeout(900); };
