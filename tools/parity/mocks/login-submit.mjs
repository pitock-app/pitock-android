// Compila con valori finti e invia: la risposta e' mockata (nessuna richiesta reale parte).
export default async (page) => {
  await page.fill('input[type=email]', 'esempio@example.com');
  await page.fill('input[type=password]', 'password-finta');
  await page.click('button[type=submit]');
  await page.waitForTimeout(1500);
};
