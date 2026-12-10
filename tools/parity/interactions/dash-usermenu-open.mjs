export default async (page) => {
  await page.getByRole('button', { name: /^Menu account/ }).last().click();
  await page.waitForTimeout(500);
};
