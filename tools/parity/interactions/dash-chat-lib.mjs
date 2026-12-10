import guard from './dash-guard.mjs';
export const open = async (page) => { await page.getByRole('button', { name: 'Chiedi a Pitock' }).first().click(); await page.waitForTimeout(900); };
const CHARTS = [
  { type: 'bar', title: 'Spesa per categoria, dicembre', points: [{ label: 'Casa', value: 221.41 }, { label: 'Servizi', value: 142.68 }, { label: 'Svago', value: 74 }, { label: 'Ristorazione', value: 59.3 }] },
  { type: 'line', title: 'Spesa mensile, ultimi 6 mesi', points: [{ label: '2026-07', value: 410.2 }, { label: '2026-08', value: 380.5 }, { label: '2026-09', value: 455 }, { label: '2026-10', value: 520.8 }, { label: '2026-11', value: 498.1 }, { label: '2026-12', value: 590.54 }] },
  { type: 'pie', title: 'Dove fai la spesa', points: [{ label: 'Lidl', value: 61.15 }, { label: 'Ikea', value: 42.05 }, { label: 'Esso', value: 37.8 }, { label: 'Stac', value: 38 }, { label: 'Soris', value: 121.1 }, { label: 'Altri negozi', value: 20 }, { label: 'Go Fit', value: 74 }] },
];
/** /v1/chat sempre mockato: nessun messaggio arriva al server. mode: ok | hang | error */
export async function mockChat(page, mode = 'ok') {
  await guard(page, {});
  await page.route(/\/v1\/chat/, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (mode === 'hang') return;
    const h = { 'access-control-allow-origin': '*' };
    if (mode === 'error') return route.fulfill({ status: 500, headers: h, contentType: 'application/json', body: JSON.stringify({ title: 'Errore', status: 500 }) });
    const n = (route.request().postDataJSON()?.messages || []).length;
    const body = n <= 1
      ? { answer: 'A dicembre hai speso 590,54 €. Casa pesa di più (221,41 €), poi Servizi (142,68 €).', grounded: true, charts: CHARTS }
      : { answer: 'Non riesco a verificare questo dato sui tuoi scontrini.', grounded: false, charts: [] };
    await route.fulfill({ status: 200, headers: h, contentType: 'application/json', body: JSON.stringify(body) });
  });
}
export async function ask(page, text) {
  await page.fill('#chat-input', text); await page.keyboard.press('Enter');
}
export const scrollPanel = (page, where) => page.evaluate((w) => { const e = document.querySelector('[role=dialog] .overflow-y-auto'); if (e) e.scrollTop = w === 'top' ? 0 : e.scrollHeight; }, where);
