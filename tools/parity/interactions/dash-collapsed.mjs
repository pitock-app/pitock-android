export default async (page) => {
  const card = page.locator('[data-card-id=by-category]');
  await card.scrollIntoViewIfNeeded();
  await card.getByRole('button', { name: /^Chiudi/ }).click(); await page.waitForTimeout(1000);
};
