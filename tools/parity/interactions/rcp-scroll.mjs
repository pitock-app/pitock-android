import { guard } from './rcp-guard.mjs';
export default async (page) => { await guard(page); await page.waitForTimeout(800); for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 500); await page.waitForTimeout(300); } for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -500); await page.waitForTimeout(300); } await page.waitForTimeout(500); };
