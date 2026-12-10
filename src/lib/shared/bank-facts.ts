// @ts-nocheck
// COPIA di pitock-web/src/features/dashboard/lib/bank-facts.ts — generata da scripts/sync-web-lib.sh, non modificare.
import type { components } from "../schema";
import type { Dataset } from "./dataset";
import type { ReceiptFact } from "./products";

type Reconciliation = components["schemas"]["Reconciliation"];

export const BANK_PREFIX = "bank:";

/** Le spese dei conti non hanno una pagina di dettaglio: niente link. */
export const receiptHref = (id: string) =>
  id.startsWith(BANK_PREFIX) ? undefined : `/receipts/${encodeURIComponent(id)}`;

/**
 * Spese dei conti senza scontrino come scontrini senza righe, fonte "bank". Quelle con uno
 * scontrino sono già nel dataset: si aggiungono solo le `expense`, così niente doppioni.
 */
export function bankFacts(reconciliation: Reconciliation): ReceiptFact[] {
  return reconciliation.transactions
    .filter((t) => t.kind === "expense")
    .map((t) => ({
      id: `${BANK_PREFIX}${t.id}`,
      // Mezzogiorno UTC: lo stesso giorno anche a Roma.
      date: `${t.date}T12:00:00.000Z`,
      merchantName: t.counterparty ?? t.description,
      merchantOriginal: t.description,
      total: -t.amount,
      category: t.category ?? "altro",
      avoidability: t.avoidability,
      source: "bank" as const,
    }));
}

/** Dataset degli scontrini con in più le spese dei conti, dal più recente. */
export function withBankFacts(dataset: Dataset, facts: ReceiptFact[]): Dataset {
  if (facts.length === 0) return dataset;
  return {
    ...dataset,
    receipts: [...dataset.receipts, ...facts].sort((a, b) => b.date.localeCompare(a.date)),
  };
}
