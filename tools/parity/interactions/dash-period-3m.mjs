export default async (page) => {
  await page.getByRole('button', { name: '3 mesi' }).click(); await page.waitForLoadState('networkidle'); await page.waitForTimeout(1500);
};
