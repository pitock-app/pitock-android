import type { Dataset, ReceiptFact } from "./analytics";
import type { components } from "./schema";

type S = components["schemas"];
export type Reconciliation = S["Reconciliation"];
export type BankAccountKind = S["BankAccountKind"];

export const BANK_PREFIX = "bank:";

export const KIND_LABEL: Record<BankAccountKind, string> = {
  bank: "Conto corrente",
  credit_card: "Carta di credito",
  wallet: "Revolut, PayPal, Satispay…",
};
export const OUTCOME_LABEL: Record<Reconciliation["transactions"][number]["kind"], string> = {
  expense: "Senza scontrino",
  covered: "Scontrino",
  transfer: "Giroconto",
  duplicate: "Doppione",
  settlement: "Saldo carta",
  income: "Entrata",
};

/** Tipo suggerito dal nome: "Carta …" è una carta di credito, le app sono wallet. */
export function guessKind(name: string): BankAccountKind {
  const n = name.toLowerCase();
  if (/carta|card|amex|nexi/.test(n)) return "credit_card";
  if (/revolut|paypal|satispay|hype|n26|wise|prepagat/.test(n)) return "wallet";
  return "bank";
}

/**
 * Spese dei conti senza scontrino come scontrini senza righe, fonte "bank". Quelle con uno
 * scontrino sono già nel dataset: si aggiungono solo le `expense`, così niente doppioni.
 */
export function bankFacts(r: Reconciliation): ReceiptFact[] {
  return r.transactions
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
export function withBankFacts(data: Dataset, facts: ReceiptFact[]): Dataset {
  if (facts.length === 0) return data;
  return {
    ...data,
    receipts: [...data.receipts, ...facts].sort((x, y) => y.date.localeCompare(x.date)),
  };
}

export interface Flow {
  from: string;
  to: string;
  value: number;
}

/**
 * Come si spostano i soldi: entrate → conti → altri conti (giroconti, saldo carta) → spese.
 * Tra due conti resta solo il saldo netto: A→B 100 e B→A 30 diventano A→B 70.
 */
export function accountFlows(r: Reconciliation): Flow[] {
  const INCOME = "Entrate";
  const SPENDING = "Spese";
  const byId = new Map(r.transactions.map((t) => [t.id, t]));
  const cents = new Map<string, number>();
  const add = (from: string, to: string, amount: number) => {
    if (from === to) return;
    const key = `${from}\u0000${to}`;
    cents.set(key, (cents.get(key) ?? 0) + Math.round(Math.abs(amount) * 100));
  };
  for (const t of r.transactions) {
    const related = t.relatedId ? byId.get(t.relatedId) : undefined;
    if (t.kind === "income") add(INCOME, t.accountName, t.amount);
    else if (t.kind === "expense" || t.kind === "covered") add(t.accountName, SPENDING, t.amount);
    else if ((t.kind === "transfer" && t.amount < 0) || t.kind === "settlement") {
      // L'altra metà fuori dal periodo: il conto di arrivo non si conosce.
      if (related) add(t.accountName, related.accountName, t.amount);
    }
  }
  const flows: Flow[] = [];
  for (const [key, value] of cents) {
    const [from = "", to = ""] = key.split("\u0000");
    const back = cents.get(`${to}\u0000${from}`) ?? 0;
    if (value > back) flows.push({ from, to, value: (value - back) / 100 });
  }
  return flows.sort((x, y) => y.value - x.value);
}
