import { describe, expect, it } from "vitest";
import * as a from "@/lib/analytics";

const receipt = (id: string, date: string, total: number | null, extra: Partial<a.ReceiptFact> = {}) =>
  ({
    id, date: `${date}T10:00:00.000Z`, total, merchantName: "Lidl", merchantOriginal: null,
    category: "alimentari", avoidability: null, source: "camera", ...extra,
  }) as a.ReceiptFact;

const item = (receiptId: string, amount: number | null, extra: Partial<a.ItemFact> = {}) =>
  ({
    receiptId, amount, description: "LATTE", quantity: 1, unitPrice: null, category: "alimentari",
    normalizedName: "Latte", brand: null, size: 1, sizeUnit: "l", avoidability: null, ...extra,
  }) as a.ItemFact;

describe("buildLines", () => {
  it("fa tornare il totale dello scontrino, con sconti e voci mancanti", () => {
    const lines = a.buildLines({
      receipts: [receipt("a", "2026-11-01", 8), receipt("b", "2026-11-02", 12), receipt("c", "2026-11-03", 5)],
      items: [item("a", 10), item("b", 10)],
    });
    expect(a.totalsBy(lines, (l) => l.receiptId).map((t) => [t.key, t.total])).toEqual([
      ["b", 12], ["a", 8], ["c", 5],
    ]);
    expect(lines.filter((l) => !l.item).map((l) => l.label)).toEqual([
      "Sconti e arrotondamenti", "Altre voci dello scontrino", "Scontrino senza righe",
    ]);
    // Da qui la dashboard decide cosa si può eliminare: righe e scontrini senza righe, non il resto.
    expect(lines.map((l) => l.kind)).toEqual(["item", "rest", "item", "rest", "receipt"]);
    expect(a.summary(lines)).toEqual({ total: 25, count: 3, average: 8.33, activeDays: 3 });
  });

  it("senza totale usa le righe e assegna il giorno italiano", () => {
    const late = { ...receipt("a", "2026-11-01", null), date: "2026-10-31T23:30:00.000Z" };
    const lines = a.buildLines({ receipts: [late], items: [item("a", 3)] });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ amount: 3, day: "2026-11-01" });
  });

  it("filtra per negozio e categoria", () => {
    const lines = a.buildLines({
      receipts: [receipt("a", "2026-11-01", 5), receipt("b", "2026-11-01", 7, { merchantName: "Coop" })],
      items: [item("a", 2, { category: "casa" })],
    });
    expect(a.summary(a.filterLines(lines, { store: null, category: "casa" })).total).toBe(2);
    expect(a.summary(a.filterLines(lines, { store: "Coop", category: null })).total).toBe(7);
  });
});

describe("prodotti", () => {
  const lines = a.buildLines({
    receipts: [
      receipt("a", "2026-10-01", 1),
      receipt("b", "2026-11-01", 4, { merchantName: "Coop" }),
      receipt("c", "2026-11-02", 1.5),
    ],
    items: [
      item("a", 1),
      item("b", 4, { quantity: 2 }),
      item("c", 1.5, { size: 500, sizeUnit: "ml" }),
    ],
  });
  const products = a.buildProducts(lines);

  it("separa i formati e calcola risparmio, confronto e variazioni", () => {
    expect(products).toHaveLength(2);
    expect(a.savings(products)).toMatchObject([{ saving: 2, best: { store: "Lidl", price: 1 } }]);
    expect(a.storeComparison(products)[0]?.stores.map((s) => s.store)).toEqual(["Lidl", "Coop"]);
    expect(a.priceChanges(products)).toMatchObject([{ first: 1, last: 2, change: 1 }]);
    expect(a.inflation(products)).toMatchObject({ rate: 1, tracked: 1 });
    expect(a.inflation([])).toBeNull();
  });

  it("confronta i formati al litro", () => {
    const [group] = a.unitPrices(products);
    expect(group?.unit).toBe("l");
    expect(group?.options.map((o) => Number(o.price.toFixed(2)))).toEqual([1.67, 3]);
  });

  it("ignora sconti e resi", () => {
    const refund = a.buildLines({ receipts: [receipt("x", "2026-11-01", -2)], items: [item("x", -2)] });
    expect(a.buildProducts(refund)).toEqual([]);
  });
});

describe("evitabilità", () => {
  it("pesa il superfluo per intero, l'utile per metà ed esclude il non classificato", () => {
    const lines = a.buildLines({
      receipts: [
        receipt("a", "2026-11-01", 50, { avoidability: "essenziale" }),
        receipt("b", "2026-11-01", 20, { avoidability: "utile" }),
        receipt("c", "2026-11-01", 30, { avoidability: "superfluo" }),
        receipt("d", "2026-11-01", 99),
      ],
      items: [],
    });
    expect(a.avoidability(lines)).toMatchObject({ index: 40, avoidable: 40 });
    expect(a.avoidability([]).index).toBeNull();
  });
});

describe("previsione", () => {
  it("senza storico segue il ritmo del mese", () => {
    const lines = a.buildLines({ receipts: [receipt("a", "2026-11-05", 100)], items: [] });
    expect(a.forecast(lines, "2026-11-10")).toMatchObject({
      spent: 100, projected: 300, average: null, pastMonths: 0,
    });
    expect(a.forecast([], "2026-11-30").projected).toBe(0);
  });

  it("conta una sola volta le spese ricorrenti non ancora arrivate", () => {
    const gym = (id: string, date: string) => receipt(id, date, 30, { merchantName: "Palestra" });
    const history = [gym("1", "2026-08-02"), gym("2", "2026-09-02"), gym("3", "2026-10-02")];
    const pending = a.forecast(a.buildLines({ receipts: history, items: [] }), "2026-11-10");
    expect(pending).toMatchObject({ projected: 30, pending: [{ store: "Palestra", amount: 30 }] });
    const paid = a.forecast(
      a.buildLines({ receipts: [...history, gym("4", "2026-11-03")], items: [] }),
      "2026-11-10",
    );
    expect(paid).toMatchObject({ projected: 30, pending: [] });
  });
});

it("i giorni della settimana partono da lunedì e contano i giorni senza spese", () => {
  expect(a.weekday("2026-11-30")).toBe(0);
  const lines = a.buildLines({ receipts: [receipt("a", "2026-11-30", 10)], items: [] });
  expect(a.weekdayAverages(lines, "2026-11-23", "2026-11-30")[0]).toBe(5);
});
