import { guard } from './rcp-guard.mjs';
export default async (page) => { await guard(page); await page.waitForTimeout(800); for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 600); await page.waitForTimeout(300); } await page.waitForTimeout(500); };
