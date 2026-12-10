// Rete di sicurezza: nessuna richiesta non-GET verso /v1 arriva al server reale.
// Registrare PRIMA dei mock specifici (l'ultimo registrato vince). Le GET passano.
export default async function guard(page, mockBody = {}) {
  await page.route(/\/v1\//, async (route) => {
    const req = route.request();
    if (req.method() === 'GET') return route.fallback();
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(mockBody) });
  });
}
