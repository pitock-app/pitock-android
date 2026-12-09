import { describe, expect, it } from "vitest";
import { buildLines } from "@/lib/analytics";
import { accountFlows, bankFacts, guessKind, withBankFacts, type Reconciliation } from "@/lib/bank";

type Tx = Reconciliation["transactions"][number];
const tx = (t: Partial<Tx> & Pick<Tx, "id" | "kind" | "amount" | "accountName">): Tx => ({
  accountId: t.accountName,
  date: "2026-11-10",
  description: "PAGAMENTO POS",
  category: null,
  counterparty: null,
  avoidability: null,
  relatedId: null,
  receiptId: null,
  merchantName: null,
  ...t,
});
const rec = (transactions: Tx[]): Reconciliation => ({
  from: "2026-11-01",
  to: "2026-11-30",
  totals: {
    receipts: 0, uncovered: 0, spending: 0, covered: 0, transfers: 0, duplicates: 0,
    settlements: 0, income: 0,
  },
  transactions,
});

describe("spese dei conti", () => {
  it("aggiunge solo le spese senza scontrino, come scontrini senza righe", () => {
    const facts = bankFacts(
      rec([
        tx({ id: "a", kind: "expense", amount: -12.5, accountName: "UniCredit", counterparty: "Bar" }),
        tx({ id: "b", kind: "covered", amount: -30, accountName: "UniCredit" }),
        tx({ id: "c", kind: "income", amount: 1000, accountName: "UniCredit" }),
      ]),
    );
    expect(facts).toHaveLength(1);
    expect(facts[0]).toMatchObject({
      id: "bank:a", total: 12.5, merchantName: "Bar", category: "altro", source: "bank",
    });
    const lines = buildLines(withBankFacts({ receipts: [], items: [], truncated: false }, facts));
    expect(lines).toMatchObject([
      { receiptId: "bank:a", amount: 12.5, kind: "receipt", label: "Spesa dal conto" },
    ]);
  });

  it("tra due conti tiene il saldo netto", () => {
    const flows = accountFlows(
      rec([
        tx({ id: "1", kind: "transfer", amount: -100, accountName: "A", relatedId: "2" }),
        tx({ id: "2", kind: "transfer", amount: 100, accountName: "B", relatedId: "1" }),
        tx({ id: "3", kind: "transfer", amount: -30, accountName: "B", relatedId: "4" }),
        tx({ id: "4", kind: "transfer", amount: 30, accountName: "A", relatedId: "3" }),
        tx({ id: "5", kind: "expense", amount: -5, accountName: "B" }),
      ]),
    );
    expect(flows).toEqual([
      { from: "A", to: "B", value: 70 },
      { from: "B", to: "Spese", value: 5 },
    ]);
  });

  it("indovina il tipo di conto dal nome", () => {
    expect(guessKind("Carta UniCredit")).toBe("credit_card");
    expect(guessKind("Revolut")).toBe("wallet");
    expect(guessKind("Intesa")).toBe("bank");
  });
});
