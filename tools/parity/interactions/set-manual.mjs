// SET_MODE: empty | focus | errors | item | video. Nessun invio al server (/v1/receipts/manual e' mockato 422).
export default async (page) => {
  const mode = process.env.SET_MODE || 'empty';
  await page.getByRole('tab', { name: 'Manuale' }).click(); await page.waitForTimeout(700);
  const form = page.locator('form[aria-label]');
  const add = form.getByRole('button', { name: 'Aggiungi riga' }).last();
  if (mode === 'focus') await form.locator('input').first().focus();
  if (mode === 'errors') { await form.locator('button[type=submit]').click(); await page.waitForTimeout(800); }
  if (mode === 'item') { await add.click(); await page.waitForTimeout(800); }
  if (mode === 'video') {
    await form.locator('input').first().focus(); await page.waitForTimeout(500);
    await add.click(); await page.waitForTimeout(800); await add.click(); await page.waitForTimeout(800);
    await form.getByRole('button', { name: /^Rimuovi/i }).first().click(); await page.waitForTimeout(800);
    await form.getByRole('button', { name: /^Rimuovi/i }).first().click(); await page.waitForTimeout(800);
  }
};
