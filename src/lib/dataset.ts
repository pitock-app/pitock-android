import type { Dataset } from "./analytics";
import { api } from "./api";
import { bankFacts, withBankFacts } from "./bank";
import { unwrap } from "./client";

const MAX_RECEIPTS = 50_000;

/** Scarica tutte le pagine del periodo, dal più recente, fino al limite. */
async function loadReceipts(from: string, to: string, signal?: AbortSignal): Promise<Dataset> {
  const data: Dataset = { receipts: [], items: [], truncated: false };
  let cursor: string | undefined;
  do {
    const page = await unwrap(
      api.GET("/v1/stats/dataset", { signal, params: { query: { from, to, cursor, limit: 1000 } } }),
    );
    // Niente push(...righe): con molti elementi supera il limite di argomenti del motore JS.
    data.receipts = data.receipts.concat(page.receipts);
    data.items = data.items.concat(page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor && data.receipts.length < MAX_RECEIPTS);
  data.truncated = cursor !== undefined;
  return data;
}

/** Scontrini del periodo più le spese dei conti senza scontrino: tutti i grafici le contano. */
export async function loadDataset(
  from: string,
  to: string,
  signal?: AbortSignal,
): Promise<Dataset> {
  const [data, facts] = await Promise.all([
    loadReceipts(from, to, signal),
    unwrap(api.GET("/v1/reconciliation", { signal, params: { query: { from, to } } })).then(
      bankFacts,
      // Senza conti o con un errore la dashboard resta quella degli scontrini.
      () => [],
    ),
  ]);
  return withBankFacts(data, facts);
}
