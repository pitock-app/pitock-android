export default async (page) => {
  const t = page.getByRole('button', { name: /^Menu account/ }).last();
  await page.waitForTimeout(800);
  await t.click(); await page.waitForTimeout(1200);
  await page.keyboard.press('Escape'); await page.waitForTimeout(800);
  await t.click(); await page.waitForTimeout(600);
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
};
