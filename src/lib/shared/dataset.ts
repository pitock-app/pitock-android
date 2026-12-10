// @ts-nocheck
// COPIA di pitock-web/src/features/dashboard/lib/dataset.ts — generata da scripts/sync-web-lib.sh, non modificare.
import type { components } from "../schema";
import { toRomeDateInput } from "./format";
import { productLabel } from "./product-text";
import type { Avoidability, Category, ItemFact, ReceiptFact } from "./products";

type Schemas = components["schemas"];
export type Dataset = Omit<Schemas["StatsDataset"], "receipts"> & { receipts: ReceiptFact[] };
type Amounts = { total: number; nReceipts: number };

/** Filtri per esercente e categoria, comuni a tutti i grafici. */
export type DatasetFilters = { store?: string; category?: Category };

const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * Scontrini e righe che passano i filtri. Con la categoria si tengono le righe di quella
 * categoria e gli scontrini con quella categoria o con almeno una riga di quella categoria.
 */
export function filterDataset(
  dataset: Pick<Dataset, "receipts" | "items">,
  filters: DatasetFilters,
) {
  const receipts = filters.store
    ? dataset.receipts.filter((r) => r.merchantName?.trim() === filters.store)
    : dataset.receipts;
  const ids = new Set(receipts.map((r) => r.id));
  let items = dataset.items.filter((item) => ids.has(item.receiptId));
  if (!filters.category) return { receipts, items };
  items = items.filter((item) => item.category === filters.category);
  const withItems = new Set(items.map((item) => item.receiptId));
  return {
    receipts: receipts.filter((r) => r.category === filters.category || withItems.has(r.id)),
    items,
  };
}

/**
 * Importo di uno scontrino che conta con il filtro di categoria: con la categoria scelta conta
 * la somma delle sue righe di quella categoria, altrimenti (o senza righe) il totale.
 */
export function receiptAmounts(
  receipts: ReceiptFact[],
  items: ItemFact[],
  category?: Category,
): Map<string, number> {
  const amounts = new Map(receipts.map((r) => [r.id, r.total ?? 0]));
  if (!category) return amounts;
  const byReceipt = new Map<string, number>();
  for (const item of items) {
    if (item.category !== category || item.amount === null) continue;
    byReceipt.set(item.receiptId, (byReceipt.get(item.receiptId) ?? 0) + item.amount);
  }
  for (const receipt of receipts) {
    const fromItems = byReceipt.get(receipt.id);
    if (fromItems !== undefined) amounts.set(receipt.id, fromItems);
  }
  return amounts;
}

/** Una voce di spesa: una riga dello scontrino, oppure la parte del totale non coperta dalle righe. */
export type CategoryLine = {
  key: string;
  receiptId: string;
  /** Giorno di Roma (YYYY-MM-DD). */
  day: string;
  merchant: string | null;
  category: Category;
  /** Descrizione della riga; null per le voci che chiudono il totale. */
  label: string | null;
  kind: "item" | "rest" | "receipt";
  /** Id della riga prodotto; null per le voci che chiudono il totale. */
  itemId: string | null;
  /** Evitabilità della riga o, se manca, dello scontrino; null se non classificata. */
  avoidability: Avoidability | null;
  quantity: number | null;
  amount: number;
};

/**
 * Voci di spesa per categoria, dal più recente. Ogni riga conta nella sua categoria; la
 * differenza tra l'importo dello scontrino e le sue righe (sconti, righe senza importo) conta
 * nella categoria dello scontrino, e uno scontrino senza righe conta per intero. La somma delle
 * voci torna quindi agli importi di `receiptAmounts`.
 */
export function categoryLines(
  receipts: ReceiptFact[],
  items: ItemFact[],
  amounts: Map<string, number>,
): CategoryLine[] {
  const byReceipt = new Map<string, ItemFact[]>();
  for (const item of items) {
    const list = byReceipt.get(item.receiptId);
    if (list) list.push(item);
    else byReceipt.set(item.receiptId, [item]);
  }
  const lines: CategoryLine[] = [];
  for (const receipt of receipts) {
    const base = {
      receiptId: receipt.id,
      day: toRomeDateInput(new Date(receipt.date)),
      merchant: receipt.merchantName?.trim() || null,
    };
    let covered = 0;
    const receiptItems = byReceipt.get(receipt.id) ?? [];
    receiptItems.forEach((item, index) => {
      const amount =
        item.amount ?? (item.unitPrice !== null ? item.unitPrice * (item.quantity ?? 1) : null);
      if (amount === null || amount === 0) return;
      covered += amount;
      lines.push({
        ...base,
        key: `${receipt.id}-${index}`,
        category: item.category,
        label: productLabel(item.description) || item.description,
        kind: "item",
        itemId: item.id,
        avoidability: item.avoidability ?? receipt.avoidability,
        quantity: item.quantity,
        amount: round2(amount),
      });
    });
    // Senza totale lo scontrino vale le sue righe: non c'è altro da chiudere.
    if (receipt.total === null && receiptItems.length > 0) continue;
    const rest = round2((amounts.get(receipt.id) ?? 0) - covered);
    if (Math.abs(rest) < 0.01) continue;
    lines.push({
      ...base,
      key: `${receipt.id}-rest`,
      category: receipt.category,
      label: null,
      kind: receiptItems.length > 0 ? "rest" : "receipt",
      itemId: null,
      avoidability: receipt.avoidability,
      quantity: null,
      amount: rest,
    });
  }
  return lines.sort((a, b) => b.day.localeCompare(a.day) || a.receiptId.localeCompare(b.receiptId));
}

function add<K extends string>(map: Map<K, Amounts>, key: K, total: number) {
  const previous = map.get(key) ?? { total: 0, nReceipts: 0 };
  map.set(key, { total: previous.total + total, nReceipts: previous.nReceipts + 1 });
}

const rows = <K extends string>(map: Map<K, Amounts>) =>
  [...map].map(([key, value]) => ({
    key,
    total: round2(value.total),
    nReceipts: value.nReceipts,
  }));

/**
 * Riepilogo come `GET /v1/stats`, calcolato sugli scontrini già filtrati. A differenza
 * dell'API la spesa per categoria segue le voci (`categoryLines`), non la categoria dello
 * scontrino: `nReceipts` conta gli scontrini con almeno una voce nella categoria.
 */
export function summarize(
  receipts: ReceiptFact[],
  amounts: Map<string, number>,
  granularity: Schemas["Stats"]["granularity"],
  lines: CategoryLine[] = categoryLines(receipts, [], amounts),
) {
  let total = 0;
  const byCategory = new Map<Category, Amounts>();
  const seen = new Set<string>();
  for (const line of lines) {
    const previous = byCategory.get(line.category) ?? { total: 0, nReceipts: 0 };
    const id = `${line.category}|${line.receiptId}`;
    byCategory.set(line.category, {
      total: previous.total + line.amount,
      nReceipts: previous.nReceipts + (seen.has(id) ? 0 : 1),
    });
    seen.add(id);
  }
  const byPeriod = new Map<string, Amounts>();
  const byMerchant = new Map<string, Amounts>();
  const bySource = new Map<ReceiptFact["source"], Amounts>();
  const withoutMerchant = { total: 0, nReceipts: 0 };
  for (const receipt of receipts) {
    const amount = amounts.get(receipt.id) ?? 0;
    total += amount;
    const day = toRomeDateInput(new Date(receipt.date));
    add(byPeriod, granularity === "year" ? day.slice(0, 4) : day.slice(0, 7), amount);
    const merchant = receipt.merchantName?.trim();
    if (merchant) add(byMerchant, merchant, amount);
    else {
      withoutMerchant.total += amount;
      withoutMerchant.nReceipts += 1;
    }
    add(bySource, receipt.source, amount);
  }
  const n = receipts.length;
  return {
    granularity,
    totals: { total: round2(total), nReceipts: n, average: n > 0 ? round2(total / n) : 0 },
    byCategory: rows(byCategory)
      .filter((row) => row.total !== 0)
      .map(({ key, ...rest }) => ({ category: key, ...rest }))
      .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category)),
    byPeriod: rows(byPeriod)
      .map(({ key, ...rest }) => ({ period: key, ...rest }))
      .sort((a, b) => a.period.localeCompare(b.period)),
    topMerchants: rows(byMerchant)
      .map(({ key, ...rest }) => ({ merchantName: key, ...rest }))
      .sort((a, b) => b.total - a.total || a.merchantName.localeCompare(b.merchantName)),
    /** Scontrini senza esercente: con `topMerchants` la somma torna al totale. */
    withoutMerchant:
      withoutMerchant.nReceipts > 0
        ? { total: round2(withoutMerchant.total), nReceipts: withoutMerchant.nReceipts }
        : null,
    bySource: rows(bySource)
      .map(({ key, ...rest }) => ({ source: key, ...rest }))
      .sort((a, b) => b.total - a.total),
  };
}

export type Summary = ReturnType<typeof summarize>;

/** Esercenti del periodo per il filtro, dal più usato. */
export function storeOptions(receipts: ReceiptFact[]): string[] {
  const counts = new Map<string, number>();
  for (const r of receipts) {
    const name = r.merchantName?.trim();
    if (name) counts.set(name, (counts.get(name) ?? 0) + (r.total ?? 0));
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([name]) => name);
}
