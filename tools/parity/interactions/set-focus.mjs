// Focus (nessuna digitazione) sul primo campo di testo/password visibile della pagina.
export default async (page) => {
  const i = page.locator('main input:not([type=hidden]):not([type=checkbox]):visible').first();
  if (await i.count()) await i.focus();
  await page.waitForTimeout(500);
};
