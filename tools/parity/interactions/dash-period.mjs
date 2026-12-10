// Il periodo vive nell'URL (solo GET): cambio e ripristino.
export default async (page) => {
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: '3 mesi' }).click(); await page.waitForLoadState('networkidle'); await page.waitForTimeout(1500);
  await page.getByRole('button', { name: '1 mese' }).click(); await page.waitForLoadState('networkidle'); await page.waitForTimeout(1500);
};
