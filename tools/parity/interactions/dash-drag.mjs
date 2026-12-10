// Riordino (dnd-kit): l'ordine sta solo in localStorage (lib/layout.ts); trascina una card sopra l'altra (stato finale: ordine scambiato, solo nel contesto di test).
export default async (page) => {
  const handle = (id) => page.locator(`[data-card-id=${id}]`).getByRole('button', { name: 'Sposta' });
  const drag = async (from, to) => {
    const h = await handle(from).boundingBox(); const t = await page.locator(`[data-card-id=${to}]`).boundingBox();
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2); await page.mouse.down();
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2 + 15, { steps: 5 });
    await page.mouse.move(t.x + t.width / 2, t.y + 60, { steps: 30 }); await page.waitForTimeout(500);
    await page.mouse.up(); await page.waitForTimeout(900);
  };
  await page.locator('[data-card-id=by-period]').scrollIntoViewIfNeeded(); await page.waitForTimeout(600);
  await page.addStyleTag({ content: '*{user-select:none!important}' });
  await drag('by-period', 'by-category');
};
