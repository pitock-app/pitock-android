import { dayKey, numberToText, parseNumber } from "./format";
import type { components } from "./schema";
import { itemsTotalMismatch } from "./shared/extraction";
import { decimalPlaces, parseItalianNumber, romeLocalInputToIso, toRomeLocalInput } from "./shared/format";

type S = components["schemas"];
type Item = NonNullable<S["ManualReceiptInput"]["items"]>[number];

export interface ItemForm {
  description: string;
  quantity: string;
  unitPrice: string;
  amount: string;
  vatRate: string;
  brand: string;
  size: string;
  sizeUnit: S["SizeUnit"] | null;
  category: S["Category"] | null;
  avoidability: S["Avoidability"] | null;
  /** Non modificabile: l'API chiede di rimandarlo invariato. */
  normalizedName: string | null;
}

export interface ReceiptForm {
  merchantName: string;
  merchantBrand: string;
  merchantVat: string;
  merchantAddress: string;
  day: string;
  /** HH:MM in Italia; vuoto = senza ora. */
  time: string;
  total: string;
  taxTotal: string;
  currency: string;
  paymentMethod: S["PaymentMethod"] | null;
  category: S["Category"] | null;
  avoidability: S["Avoidability"] | null;
  notes: string;
  items: ItemForm[];
}

export const emptyItem = (): ItemForm => ({
  description: "", quantity: "1", unitPrice: "", amount: "", vatRate: "", brand: "", size: "",
  sizeUnit: null, category: null, avoidability: null, normalizedName: null,
});

export const emptyForm = (): ReceiptForm => ({
  merchantName: "", merchantBrand: "", merchantVat: "", merchantAddress: "",
  day: dayKey(new Date()), time: "", total: "", taxTotal: "", currency: "EUR",
  paymentMethod: "sconosciuto", category: "altro", avoidability: null, notes: "", items: [],
});

export const formFromExtraction = (e: S["ExtractionDetail"]): ReceiptForm => ({
  merchantName: e.merchantName ?? "",
  merchantBrand: e.merchantBrand ?? "",
  merchantVat: e.merchantVat ?? "",
  merchantAddress: e.merchantAddress ?? "",
  day: e.purchasedAt ? dayKey(e.purchasedAt) : "",
  time: e.purchasedAt ? timeKey(e.purchasedAt) : "",
  total: numberToText(e.total),
  taxTotal: numberToText(e.taxTotal),
  currency: e.currency,
  paymentMethod: e.paymentMethod,
  category: e.category,
  avoidability: e.avoidability,
  notes: e.notes ?? "",
  items: e.items.map((i) => ({
    description: i.description,
    quantity: numberToText(i.quantity),
    unitPrice: numberToText(i.unitPrice),
    amount: numberToText(i.amount),
    vatRate: numberToText(i.vatRate),
    brand: i.brand ?? "",
    size: numberToText(i.size),
    sizeUnit: i.sizeUnit,
    category: i.category,
    avoidability: i.avoidability,
    normalizedName: i.normalizedName,
  })),
});

const ZONE = "Europe/Rome";
const zoned = (ms: number): Record<string, string> =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: ZONE, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit",
    }).formatToParts(ms).map((p) => [p.type, p.value]),
  );

/** Ora HH:MM in Italia, come la mostra il sito. */
export const timeKey = (iso: string): string => {
  const p = zoned(new Date(iso).getTime());
  return `${p.hour}:${p.minute}`;
};

/** Giorno + HH:MM italiani in un istante ISO (gestisce ora legale). */
function zonedIso(day: string, time: string): string {
  const [y = 0, m = 1, d = 1] = day.split("-").map(Number);
  const [h = 0, mi = 0] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const p = zoned(guess) as Record<string, string>;
  const asUtc = Date.UTC(...(["year", "month", "day", "hour", "minute"] as const).map((k, i) => Number(p[k]) - (i === 1 ? 1 : 0)) as [number, number, number, number, number]);
  return new Date(guess - (asUtc - guess)).toISOString();
}

/** Valore di purchasedAt: solo giorno se non c'è l'ora; errore se l'ora è malformata. */
function purchasedAtOf(form: ReceiptForm): string | null {
  if (!form.day) return null;
  const time = form.time.trim();
  if (!time) return form.day;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error("Ora: usa il formato HH:MM, ad esempio 14:30.");
  return zonedIso(form.day, time);
}

function number(text: string, label: string): number | null {
  const value = parseNumber(text);
  if (value === undefined) throw new Error(`${label}: numero non valido. Esempio: 1234,56`);
  return value;
}

function toItem(i: ItemForm, index: number): Item {
  const at = `Riga ${index + 1}`;
  const description = i.description.trim();
  if (!description) throw new Error(`${at}: scrivi una descrizione.`);
  const quantity = number(i.quantity, `${at}, quantità`);
  const unitPrice = number(i.unitPrice, `${at}, prezzo`);
  const amount = number(i.amount, `${at}, importo`);
  const vatRate = number(i.vatRate, `${at}, IVA`);
  const size = number(i.size, `${at}, formato`);
  if (vatRate !== null && (vatRate < 0 || vatRate > 100)) {
    throw new Error(`${at}: l'IVA va da 0 a 100.`);
  }
  if (size !== null && size <= 0) throw new Error(`${at}: il formato deve essere maggiore di 0.`);
  return {
    description,
    ...(quantity !== null ? { quantity } : {}),
    ...(unitPrice !== null ? { unitPrice } : {}),
    ...(amount !== null ? { amount } : {}),
    ...(vatRate !== null ? { vatRate } : {}),
    ...(i.category ? { category: i.category } : {}),
    normalizedName: i.normalizedName,
    brand: i.brand.trim() || null,
    size,
    sizeUnit: size === null ? null : i.sizeUnit,
    avoidability: i.avoidability,
  };
}

function currencyOf(form: ReceiptForm) {
  const currency = form.currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error("Valuta: usa 3 lettere, per esempio EUR.");
  return currency;
}

/** Corpo di POST /v1/receipts/manual. Lancia un errore leggibile se un campo non è valido. */
export function toManualInput(form: ReceiptForm): S["ManualReceiptInput"] {
  const merchantName = form.merchantName.trim();
  if (!merchantName) throw new Error("Scrivi il nome del negozio.");
  if (!form.day) throw new Error("Scegli la data.");
  const total = number(form.total, "Totale");
  if (total === null) throw new Error("Scrivi il totale.");
  const taxTotal = number(form.taxTotal, "IVA totale");
  const merchantBrand = form.merchantBrand.trim();
  const merchantVat = form.merchantVat.trim();
  const notes = form.notes.trim();
  return {
    merchantName,
    purchasedAt: purchasedAtOf(form) as string,
    total,
    currency: currencyOf(form),
    paymentMethod: form.paymentMethod ?? "sconosciuto",
    category: form.category ?? "altro",
    ...(merchantBrand ? { merchantBrand } : {}),
    ...(merchantVat ? { merchantVat } : {}),
    ...(taxTotal !== null ? { taxTotal } : {}),
    ...(form.avoidability ? { avoidability: form.avoidability } : {}),
    ...(notes ? { notes } : {}),
    items: form.items.map(toItem),
  };
}

/** Corpo di PATCH /v1/extractions/{id}. Se giorno e ora non cambiano, conserva l'istante originale. */
export function toPatch(
  form: ReceiptForm,
  original: Pick<S["ExtractionDetail"], "purchasedAt">,
): S["ExtractionPatch"] {
  const sameMoment =
    original.purchasedAt !== null &&
    dayKey(original.purchasedAt) === form.day &&
    timeKey(original.purchasedAt) === form.time.trim();
  return {
    merchantName: form.merchantName.trim() || null,
    merchantBrand: form.merchantBrand.trim() || null,
    merchantVat: form.merchantVat.trim() || null,
    merchantAddress: form.merchantAddress.trim() || null,
    purchasedAt: sameMoment ? original.purchasedAt : purchasedAtOf(form),
    currency: currencyOf(form),
    total: number(form.total, "Totale"),
    taxTotal: number(form.taxTotal, "IVA totale"),
    paymentMethod: form.paymentMethod,
    category: form.category,
    avoidability: form.avoidability,
    notes: form.notes.trim() || null,
    items: form.items.map(toItem),
  };
}

// --- Inserimento manuale come pitock-web features/manual-entry/manual-entry.schema.ts ---

/** Valori iniziali: data e ora di adesso (fuso di Roma), categoria e metodo da scegliere, EUR, nessuna riga. */
export function manualFormDefaults(now: Date = new Date()): ReceiptForm {
  const [day = "", time = ""] = toRomeLocalInput(now).split("T");
  return { ...emptyForm(), day, time, paymentMethod: null, category: null, items: [] };
}

/** Riga nuova come la web: quantità vuota. */
export const emptyManualItem = (): ItemForm => ({ ...emptyItem(), quantity: "" });

/** Messaggi di it.manualEntry.errors della web. */
export const MANUAL_ERRORS = {
  merchantRequired: "Inserisci il nome dell'esercente.",
  merchantTooLong: "Massimo 200 caratteri.",
  dateRequired: "Inserisci data e ora.",
  dateInvalid: "Data non valida.",
  dateFuture: "La data non può essere nel futuro.",
  amountRequired: "Inserisci il totale.",
  amountInvalid: "Importo non valido: usa il formato 12,50.",
  amountDecimals: "Massimo 2 decimali.",
  quantityDecimals: "Massimo 3 decimali.",
  quantityRange: "Quantità fuori dai limiti consentiti.",
  amountRange: "Importo fuori dai limiti consentiti.",
  numberInvalid: "Numero non valido.",
  vatRateRange: "L'aliquota deve essere tra 0 e 100.",
  categoryRequired: "Scegli una categoria.",
  paymentMethodRequired: "Scegli un metodo di pagamento.",
  currencyInvalid: "Usa un codice di 3 lettere, es. EUR.",
  vatTooLong: "Massimo 32 caratteri.",
  notesTooLong: "Massimo 2000 caratteri.",
  descriptionRequired: "Inserisci la descrizione della riga.",
  descriptionTooLong: "Massimo 500 caratteri.",
} as const;

const E = MANUAL_ERRORS;
/** Limiti del contratto (`ManualReceiptInput`). */
const MAX_AMOUNT = 9999999999.99;
const MAX_QUANTITY = 9999999;

/** Campo con errore: nome del campo dello scontrino oppure `items.<indice>.<campo>`; purchasedAt = giorno + ora. */
export type ManualErrors = Record<string, string>;

export type ManualValidation =
  | { ok: true; input: S["ManualReceiptInput"] }
  | { ok: false; errors: ManualErrors };

/** Valida come lo schema zod della web e restituisce gli errori per campo, o il corpo della richiesta. */
export function validateManualForm(form: ReceiptForm, now: number = Date.now()): ManualValidation {
  const errors: ManualErrors = {};
  const num = (
    key: string, text: string, decimals: number, max: number, min: number,
    m: { invalid: string; decimals: string; range: string },
  ): number | undefined => {
    if (!text.trim()) return undefined;
    const parsed = parseItalianNumber(text);
    const issue =
      parsed === null ? m.invalid
        : decimalPlaces(text) > decimals ? m.decimals
          : parsed < min || parsed > max ? m.range
            : null;
    if (issue) errors[key] = issue;
    return issue ? undefined : (parsed ?? undefined);
  };
  const amountMsgs = { invalid: E.amountInvalid, decimals: E.amountDecimals, range: E.amountRange };
  const amount = (key: string, text: string) => num(key, text, 2, MAX_AMOUNT, -MAX_AMOUNT, amountMsgs);

  const merchantName = form.merchantName.trim();
  if (!merchantName) errors.merchantName = E.merchantRequired;
  else if (merchantName.length > 200) errors.merchantName = E.merchantTooLong;

  let purchasedAt: string | null = null;
  if (!form.day || !form.time.trim()) errors.purchasedAt = E.dateRequired;
  else {
    purchasedAt = romeLocalInputToIso(`${form.day}T${form.time.trim()}`);
    if (!purchasedAt) errors.purchasedAt = E.dateInvalid;
    // Un minuto di tolleranza per gli orologi non sincronizzati.
    else if (Date.parse(purchasedAt) > now + 60_000) errors.purchasedAt = E.dateFuture;
  }

  const total = amount("total", form.total);
  if (total === undefined && !errors.total) errors.total = E.amountRequired;
  const currency = form.currency.trim();
  if (!/^[A-Za-z]{3}$/.test(currency)) errors.currency = E.currencyInvalid;
  if (!form.category) errors.category = E.categoryRequired;
  if (!form.paymentMethod) errors.paymentMethod = E.paymentMethodRequired;
  const merchantVat = form.merchantVat.trim();
  if (merchantVat.length > 32) errors.merchantVat = E.vatTooLong;
  const taxTotal = amount("taxTotal", form.taxTotal);
  const notes = form.notes.trim();
  if (notes.length > 2000) errors.notes = E.notesTooLong;

  const items = form.items.map((item, index) => {
    const at = `items.${index}.`;
    const description = item.description.trim();
    if (!description) errors[`${at}description`] = E.descriptionRequired;
    else if (description.length > 500) errors[`${at}description`] = E.descriptionTooLong;
    return {
      description,
      quantity: num(`${at}quantity`, item.quantity, 3, MAX_QUANTITY, -MAX_QUANTITY, {
        invalid: E.numberInvalid, decimals: E.quantityDecimals, range: E.quantityRange,
      }),
      unitPrice: amount(`${at}unitPrice`, item.unitPrice),
      amount: amount(`${at}amount`, item.amount),
      vatRate: num(`${at}vatRate`, item.vatRate, 2, 100, 0, {
        invalid: E.numberInvalid, decimals: E.amountDecimals, range: E.vatRateRange,
      }),
      category: item.category ?? undefined,
      avoidability: item.avoidability ?? undefined,
    };
  });

  if (Object.keys(errors).length) return { ok: false, errors };
  // I campi facoltativi vuoti non vengono inviati.
  const input = JSON.parse(
    JSON.stringify({
      merchantName,
      purchasedAt,
      total,
      currency: currency.toUpperCase(),
      category: form.category,
      paymentMethod: form.paymentMethod,
      avoidability: form.avoidability ?? undefined,
      merchantVat: merchantVat || undefined,
      taxTotal,
      notes: notes || undefined,
      items: items.length ? items : undefined,
    }),
  ) as S["ManualReceiptInput"];
  return { ok: true, input };
}

/**
 * Totale delle righe: somma degli importi, oppure quantità × prezzo unitario
 * se l'importo manca. Null se nessuna riga ha valori utilizzabili.
 */
export function totalFromItems(items: readonly Pick<ItemForm, "amount" | "unitPrice" | "quantity">[]): number | null {
  let sum = 0;
  let found = false;
  for (const item of items) {
    const amount = parseItalianNumber(item.amount);
    if (amount !== null) {
      sum += amount;
      found = true;
      continue;
    }
    const unitPrice = parseItalianNumber(item.unitPrice);
    if (unitPrice === null) continue;
    sum += (parseItalianNumber(item.quantity) ?? 1) * unitPrice;
    found = true;
  }
  return found ? Math.round(sum * 100) / 100 : null;
}

/** Righe che non tornano col totale (oltre la tolleranza del backend), come ExtractionForm della web. */
export const formItemsMismatch = (form: Pick<ReceiptForm, "total" | "items">) =>
  itemsTotalMismatch(parseItalianNumber(form.total), totalFromItems(form.items));
