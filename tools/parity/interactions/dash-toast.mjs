// Toast sonner: cambio categoria di una voce con PATCH /v1/entries MOCKATO (guard).
import guard from './dash-guard.mjs';
export default async (page) => {
  await guard(page, {});
  await page.getByRole('button', { name: /^Casa/ }).click(); await page.waitForTimeout(800);
  const sel = page.locator('select[aria-label^="Categoria di"]').first();
  await sel.scrollIntoViewIfNeeded();
  const opts = await sel.locator('option').evaluateAll((o) => o.map((x) => x.value));
  const cur = await sel.inputValue();
  await sel.selectOption(opts.find((v) => v && v !== cur));
  await page.waitForSelector('[data-sonner-toast]', { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(400);
};
