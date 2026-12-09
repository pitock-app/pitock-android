import type { components } from "./schema";
import { AVOIDABILITIES, dayKey } from "./format";

type S = components["schemas"];
/** Fonte "bank": spesa di un conto senza scontrino, dalla riconciliazione. */
export type ReceiptFact = Omit<S["StatsReceiptFact"], "source"> & {
  source: S["StatsReceiptFact"]["source"] | "bank";
};
export type ItemFact = S["StatsItemFact"];
export type Category = S["Category"];
export type Avoidability = S["Avoidability"];

export interface Dataset {
  receipts: ReceiptFact[];
  items: ItemFact[];
  truncated: boolean;
}

/** Una voce di spesa. Per ogni scontrino la somma delle voci è uguale al totale. */
export interface Line {
  receiptId: string;
  day: string;
  store: string;
  label: string;
  amount: number;
  category: Category;
  avoidability: Avoidability | null;
  source: ReceiptFact["source"];
  item: ItemFact | null;
  /** Riga prodotto, resto dello scontrino (sconti, righe senza importo) o scontrino senza righe. */
  kind: "item" | "rest" | "receipt";
}

export interface Filters {
  store: string | null;
  category: Category | null;
}

export const NO_STORE = "Senza negozio";
export const round2 = (n: number) => Math.round(n * 100) / 100;
export const sum = <T>(list: readonly T[], value: (x: T) => number) =>
  list.reduce((total, x) => total + value(x), 0);

export function groupBy<T, K>(list: readonly T[], key: (x: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const x of list) {
    const k = key(x);
    const group = groups.get(k);
    if (group) group.push(x);
    else groups.set(k, [x]);
  }
  return groups;
}

/** Trasforma scontrini e righe in voci: la differenza dal totale diventa una voce a parte. */
export function buildLines(data: Pick<Dataset, "receipts" | "items">): Line[] {
  const byReceipt = groupBy(data.items, (i) => i.receiptId);
  return data.receipts.flatMap((r) => {
    const base = {
      receiptId: r.id,
      day: dayKey(r.date),
      store: r.merchantName ?? NO_STORE,
      source: r.source,
    };
    const lines: Line[] = (byReceipt.get(r.id) ?? [])
      .filter((i) => i.amount !== null)
      .map((i) => ({
        ...base,
        label: i.description,
        amount: i.amount ?? 0,
        category: i.category,
        avoidability: i.avoidability ?? r.avoidability,
        item: i,
        kind: "item" as const,
      }));
    const listed = sum(lines, (l) => l.amount);
    const rest = round2((r.total ?? listed) - listed);
    if (rest !== 0 || lines.length === 0) {
      lines.push({
        ...base,
        label:
          lines.length === 0
            ? r.source === "bank"
              ? "Spesa dal conto"
              : "Scontrino senza righe"
            : rest < 0
              ? "Sconti e arrotondamenti"
              : "Altre voci dello scontrino",
        amount: rest,
        category: r.category,
        avoidability: r.avoidability,
        item: null,
        kind: lines.length === 0 ? "receipt" : "rest",
      });
    }
    return lines;
  });
}

export const filterLines = (lines: Line[], f: Filters) =>
  lines.filter(
    (l) => (!f.store || l.store === f.store) && (!f.category || l.category === f.category),
  );

export interface Total {
  key: string;
  total: number;
  receipts: number;
}

/** Totali per chiave, dal più alto. */
export function totalsBy(lines: Line[], key: (l: Line) => string): Total[] {
  return [...groupBy(lines, key)]
    .map(([k, group]) => ({
      key: k,
      total: round2(sum(group, (l) => l.amount)),
      receipts: new Set(group.map((l) => l.receiptId)).size,
    }))
    .sort((a, b) => b.total - a.total);
}

export function summary(lines: Line[]) {
  const total = round2(sum(lines, (l) => l.amount));
  const count = new Set(lines.map((l) => l.receiptId)).size;
  const activeDays = new Set(lines.map((l) => l.day)).size;
  return { total, count, average: count ? round2(total / count) : 0, activeDays };
}

/** 0 = lunedì … 6 = domenica. */
export const weekday = (day: string) => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;

export const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Tutti i giorni da `from` a `to` inclusi. */
export function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return days;
}

/** Spesa media per giorno della settimana, contando anche i giorni senza spese. */
export function weekdayAverages(lines: Line[], from: string, to: string): number[] {
  const totals = new Array<number>(7).fill(0);
  const counts = new Array<number>(7).fill(0);
  for (const d of daysBetween(from, to)) counts[weekday(d)]! += 1;
  for (const l of lines) totals[weekday(l.day)]! += l.amount;
  return totals.map((t, i) => (counts[i] ? round2(t / counts[i]!) : 0));
}

export function highlights(lines: Line[]) {
  const receipts = totalsBy(lines, (l) => l.receiptId);
  const biggest = receipts[0];
  const favorite = totalsBy(
    lines.filter((l) => l.store !== NO_STORE),
    (l) => l.store,
  ).sort((a, b) => b.receipts - a.receipts || b.total - a.total)[0];
  const products = buildProducts(lines).sort((a, b) => b.purchases.length - a.purchases.length);
  return {
    biggest: biggest && {
      ...biggest,
      store: lines.find((l) => l.receiptId === biggest.key)?.store ?? NO_STORE,
    },
    favorite,
    topDay: totalsBy(lines, (l) => l.day)[0],
    mostBought: products[0] && products[0].purchases.length > 1 ? products[0] : undefined,
  };
}

/** Coppie negozio e categoria con la spesa, dalla più alta. */
export function flow(lines: Line[]) {
  return totalsBy(lines, (l) => JSON.stringify([l.store, l.category]))
    .filter((t) => t.total > 0)
    .map((t) => {
      const [store, category] = JSON.parse(t.key) as [string, Category];
      return { store, category, total: t.total };
    });
}

// ---- prodotti ----

export interface Purchase {
  day: string;
  store: string;
  price: number;
  quantity: number;
  receiptId: string;
}

export interface Product {
  key: string;
  name: string;
  type: string;
  category: Category;
  size: number | null;
  sizeUnit: ItemFact["sizeUnit"];
  spent: number;
  /** In ordine di data. */
  purchases: Purchase[];
}

const clean = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** Stesso prodotto = stesso nome, marca e formato; senza nome normalizzato vale la descrizione. */
export function buildProducts(lines: Line[]): Product[] {
  const products = new Map<string, Product>();
  for (const l of lines) {
    const i = l.item;
    if (!i || l.amount <= 0) continue; // sconti e resi non sono acquisti
    const quantity = i.quantity && i.quantity > 0 ? i.quantity : 1;
    const type = i.normalizedName ?? i.description;
    const key = i.normalizedName
      ? [i.normalizedName, i.brand ?? "", i.size ?? "", i.sizeUnit ?? ""].map(String).map(clean).join("|")
      : clean(i.description);
    const format = i.size && i.sizeUnit ? `${String(i.size).replace(".", ",")} ${i.sizeUnit}` : "";
    let p = products.get(key);
    if (!p) {
      p = {
        key,
        name: i.normalizedName ? [type, i.brand, format].filter(Boolean).join(" ") : type,
        type: clean(type),
        category: l.category,
        size: i.size,
        sizeUnit: i.sizeUnit,
        spent: 0,
        purchases: [],
      };
      products.set(key, p);
    }
    p.spent = round2(p.spent + l.amount);
    p.purchases.push({
      day: l.day,
      store: l.store,
      price: l.amount / quantity,
      quantity,
      receiptId: l.receiptId,
    });
  }
  for (const p of products.values()) p.purchases.sort((a, b) => a.day.localeCompare(b.day));
  return [...products.values()].sort((a, b) => b.spent - a.spent);
}

const average = (purchases: Purchase[]) =>
  sum(purchases, (p) => p.price * p.quantity) / sum(purchases, (p) => p.quantity);

/** Quanto si risparmiava pagando sempre il prezzo più basso del periodo. */
export function savings(products: Product[]) {
  return products
    .map((p) => {
      const best = p.purchases.reduce((a, b) => (b.price < a.price ? b : a));
      const saving = round2(sum(p.purchases, (x) => (x.price - best.price) * x.quantity));
      return { product: p, best, saving };
    })
    .filter((s) => s.saving > 0)
    .sort((a, b) => b.saving - a.saving);
}

/** Prezzo medio per negozio, dal più economico, per i prodotti comprati in più negozi. */
export function storeComparison(products: Product[]) {
  return products
    .map((product) => ({
      product,
      stores: [...groupBy(product.purchases.filter((p) => p.store !== NO_STORE), (p) => p.store)]
        .map(([store, purchases]) => ({ store, price: average(purchases) }))
        .sort((a, b) => a.price - b.price),
    }))
    .filter((c) => c.stores.length > 1)
    .map((c) => ({ ...c, gap: 1 - c.stores[0]!.price / c.stores.at(-1)!.price }))
    .sort((a, b) => b.gap - a.gap);
}

/** Variazione tra il primo e l'ultimo giorno di acquisto; un solo giorno non basta. */
export function priceChanges(products: Product[]) {
  return products.flatMap((product) => {
    const firstDay = product.purchases[0]!.day;
    const lastDay = product.purchases.at(-1)!.day;
    if (firstDay === lastDay) return [];
    const first = average(product.purchases.filter((p) => p.day === firstDay));
    const last = average(product.purchases.filter((p) => p.day === lastDay));
    return [{ product, firstDay, lastDay, first, last, change: last / first - 1 }];
  });
}

/** Variazione media dei prezzi, pesata sulla spesa di ogni prodotto. */
export function inflation(products: Product[]) {
  const tracked = priceChanges(products);
  if (tracked.length === 0) return null;
  const spent = sum(tracked, (c) => c.product.spent);
  const moved = tracked.filter((c) => Math.abs(c.change) >= 0.001);
  return {
    rate: sum(tracked, (c) => c.change * c.product.spent) / spent,
    tracked: tracked.length,
    up: moved.filter((c) => c.change > 0).sort((a, b) => b.change - a.change),
    down: moved.filter((c) => c.change < 0).sort((a, b) => a.change - b.change),
  };
}

const BASE_UNIT: Record<string, { unit: "kg" | "l" | "pz"; factor: number }> = {
  g: { unit: "kg", factor: 0.001 },
  kg: { unit: "kg", factor: 1 },
  ml: { unit: "l", factor: 0.001 },
  cl: { unit: "l", factor: 0.01 },
  l: { unit: "l", factor: 1 },
  pz: { unit: "pz", factor: 1 },
};

/** Formati e marche dello stesso tipo di prodotto, confrontati al kg o al litro. */
export function unitPrices(products: Product[]) {
  const priced = products.flatMap((product) => {
    const base = product.sizeUnit ? BASE_UNIT[product.sizeUnit] : undefined;
    if (!base || !product.size) return [];
    const price = average(product.purchases) / (product.size * base.factor);
    return [{ product, unit: base.unit, price }];
  });
  return [...groupBy(priced, (p) => `${p.product.type}|${p.unit}`).values()]
    .filter((options) => options.length > 1)
    .map((options) => {
      const sorted = options.sort((a, b) => a.price - b.price);
      const priciest = sorted[sorted.length - 1]!.price;
      return {
        type: sorted[0]!.product.type,
        unit: sorted[0]!.unit,
        options: sorted,
        gap: ((priciest - sorted[0]!.price) / priciest) * 100,
      };
    })
    // Stesso prezzo al kg: niente da scegliere, come sul sito.
    .filter((g) => g.gap >= 1)
    .sort((x, y) => y.gap - x.gap);
}

// ---- evitabilità ----

export type Level = Avoidability | "non classificato";
export const LEVELS: readonly Level[] = [...AVOIDABILITIES, "non classificato"];
export const levelOf = (l: Line): Level => l.avoidability ?? "non classificato";

/** Indice 0–100: il superfluo conta per intero, l'utile per metà. null se niente è classificato. */
export function avoidability(lines: Line[]) {
  const by = Object.fromEntries(
    LEVELS.map((level) => [
      level,
      round2(sum(lines.filter((l) => levelOf(l) === level), (l) => l.amount)),
    ]),
  ) as Record<Level, number>;
  const classified = by.essenziale + by.utile + by.superfluo;
  const avoidable = round2(by.superfluo + by.utile / 2);
  return {
    by,
    avoidable,
    index:
      classified > 0
        ? Math.min(100, Math.max(0, Math.round((avoidable / classified) * 100)))
        : null,
  };
}

// ---- previsione del mese ----

const daysInMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y!, m!, 0)).getUTCDate();
};

export const addMonths = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1 + n, 1)).toISOString().slice(0, 7);
};

/** Negozi con un solo scontrino in ognuno degli ultimi 3 mesi e importi entro il 10% dalla media. */
function recurring(lines: Line[], months: string[]) {
  if (months.length < 3) return [];
  return [...groupBy(lines.filter((l) => l.store !== NO_STORE), (l) => l.store)].flatMap(
    ([store, group]) => {
      const perMonth = months.map((m) =>
        totalsBy(group.filter((l) => l.day.startsWith(m)), (l) => l.receiptId),
      );
      if (perMonth.some((receipts) => receipts.length !== 1)) return [];
      const amounts = perMonth.map((receipts) => receipts[0]!.total);
      const mean = sum(amounts, (a) => a) / amounts.length;
      if (mean <= 0 || amounts.some((a) => Math.abs(a - mean) > mean * 0.1)) return [];
      return [{ store, amount: round2(mean) }];
    },
  );
}

/**
 * Stima di fine mese. Il ritmo dei giorni rimanenti unisce quello del mese in corso (pesa di più
 * col passare dei giorni) e quello dei mesi passati. Le spese ricorrenti si contano una volta sola.
 */
export function forecast(history: Line[], today: string) {
  const month = today.slice(0, 7);
  const dayOfMonth = Number(today.slice(8));
  const days = daysInMonth(month);
  const firstMonth = history.reduce((min, l) => (l.day < min ? l.day : min), today).slice(0, 7);
  const past: string[] = [];
  for (let i = 1; i <= 6 && addMonths(month, -i) >= firstMonth; i++) past.push(addMonths(month, -i));

  const current = history.filter((l) => l.day.startsWith(month) && l.day <= today);
  const pastLines = history.filter((l) => past.includes(l.day.slice(0, 7)));
  const fixed = recurring(pastLines, past.slice(0, 3));
  const fixedStores = new Set(fixed.map((f) => f.store));
  const variable = (lines: Line[]) =>
    sum(lines.filter((l) => !fixedStores.has(l.store)), (l) => l.amount);

  const spent = sum(current, (l) => l.amount);
  const currentPace = variable(current) / dayOfMonth;
  const pastPace = past.length ? variable(pastLines) / sum(past, daysInMonth) : null;
  const weight = pastPace === null ? 1 : dayOfMonth / days;
  const daily = Math.max(0, weight * currentPace + (1 - weight) * (pastPace ?? 0));
  const pending = fixed.filter((f) => !current.some((l) => l.store === f.store));

  let running = 0;
  const actual = daysBetween(`${month}-01`, today).map((day) => {
    running += sum(current.filter((l) => l.day === day), (l) => l.amount);
    return round2(running);
  });
  return {
    spent: round2(spent),
    projected: round2(spent + daily * (days - dayOfMonth) + sum(pending, (p) => p.amount)),
    daily: round2(daily),
    dayOfMonth,
    days,
    pastMonths: past.length,
    average: past.length ? round2(sum(pastLines, (l) => l.amount) / past.length) : null,
    previous: past[0]
      ? round2(sum(pastLines.filter((l) => l.day.startsWith(past[0]!)), (l) => l.amount))
      : null,
    pending,
    actual,
  };
}
