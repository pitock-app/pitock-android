// Tooltip touch recharts: periodo "1 anno" (solo URL, GET) e dito premuto sul grafico (CDP touch).
// Lo stato finale lascia il tocco premuto (tooltip visibile); il rilascio avviene alla chiusura del contesto.
export default async (page) => {
  await page.getByRole('button', { name: '1 anno' }).click();
  await page.waitForLoadState('networkidle'); await page.waitForTimeout(1500);
  const card = page.locator('[data-card-id=by-period]');
  await card.scrollIntoViewIfNeeded(); await page.waitForTimeout(1500);
  const box = await card.locator('.recharts-wrapper').first().boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const pt = (f) => [{ x: box.x + box.width * f, y: box.y + box.height * 0.6, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(0.8) });
  await page.waitForTimeout(900);
  for (const f of [0.72, 0.6, 0.5, 0.4]) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(f) }); await page.waitForTimeout(500); }
};
