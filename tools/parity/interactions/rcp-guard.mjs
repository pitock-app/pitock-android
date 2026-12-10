// Blocca ogni richiesta non-GET verso l'API (nessuna scrittura possibile).
export async function guard(page) {
  await page.route(/\/v1\//, (route) => route.request().method() === 'GET' || route.request().method() === 'OPTIONS' ? route.fallback() : route.abort());
}
