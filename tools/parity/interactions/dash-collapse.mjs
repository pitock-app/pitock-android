// Collassa/espande una card: preferenza solo in localStorage del contesto di test.
export default async (page) => {
  const card = page.locator('[data-card-id=by-category]');
  await card.scrollIntoViewIfNeeded(); await page.waitForTimeout(800);
  await card.getByRole('button', { name: /^Chiudi/ }).click(); await page.waitForTimeout(1000);
  await card.getByRole('button', { name: /^Apri/ }).click(); await page.waitForTimeout(1000);
};
