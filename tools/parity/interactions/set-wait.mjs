// Attende SET_WAIT ms (react-query riprova gli errori 5xx con backoff prima di mostrare lo stato errore).
export default async (page) => { await page.waitForTimeout(Number(process.env.SET_WAIT || 10000)); };
