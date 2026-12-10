import { guard } from './rcp-guard.mjs';
export default async (page) => { await guard(page); const b = await page.locator('[data-testid=receipt-card] a').first().boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(400); };
