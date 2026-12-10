// Spunta le due checkbox di /register solo lato client (nessun submit): stato "selezionato" di Chrome.
export default async (page) => {
  for (const c of await page.locator('main input[type=checkbox]').all()) await c.check();
  await page.waitForTimeout(300);
};
