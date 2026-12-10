// Apre il dialog "Elimina account" e lo annulla; DELETE /v1/account e' bloccato per sicurezza. SET_CLOSE=1 -> annulla (video).
export default async (page) => {
  await page.route('**/v1/account', (r) => r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":{"code":"BLOCKED","message":"mock","requestId":"m"}}' }));
  await page.getByRole('button', { name: /elimina/i }).first().click();
  await page.waitForTimeout(700);
  if (process.env.SET_CLOSE) { await page.getByRole('button', { name: 'Annulla' }).click(); await page.waitForTimeout(700); }
};
