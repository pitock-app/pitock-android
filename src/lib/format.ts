export const CATEGORIES = [
  "alimentari", "ristorazione", "trasporti", "carburante", "salute", "casa",
  "abbigliamento", "tecnologia", "svago", "servizi", "igiene", "altro",
] as const;
export const PAYMENT_METHODS = ["contanti", "carta", "bancomat", "altro", "sconosciuto"] as const;
export const AVOIDABILITIES = ["essenziale", "utile", "superfluo"] as const;
export const SIZE_UNITS = ["g", "kg", "ml", "cl", "l", "pz"] as const;
export const PROVIDERS = ["anthropic", "openai", "openrouter"] as const;

export const SOURCE_LABEL = {
  camera: "Foto", file: "File", manual: "Manuale", bank: "Conto",
} as const;
export const STATUS_LABEL = {
  pending_upload: "Caricamento incompleto",
  uploaded: "In coda",
  processing: "In elaborazione",
  extracted: "Pronto",
  failed: "Errore",
} as const;

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function money(value: number | null | undefined, currency = "EUR"): string {
  if (value === null || value === undefined) return "–";
  try {
    return new Intl.NumberFormat("it-IT", { style: "currency", currency }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`; // codice valuta sconosciuto
  }
}

export const percent = (ratio: number) =>
  new Intl.NumberFormat("it-IT", { style: "percent", maximumFractionDigits: 1 }).format(ratio);

const ZONE = "Europe/Rome";

/** Giorno YYYY-MM-DD in Italia, come raggruppa l'API. */
export const dayKey = (date: string | Date): string =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date(date));

export const formatDate = (iso: string | null | undefined): string =>
  iso
    ? new Intl.DateTimeFormat("it-IT", {
        timeZone: ZONE, day: "2-digit", month: "short", year: "numeric",
      }).format(new Date(iso))
    : "Senza data";

/** Numero scritto all'italiana: "1.234,56", "12,5" o "12.50". null se vuoto, undefined se non valido. */
export function parseNumber(text: string): number | null | undefined {
  const clean = text.replace(/[\s€]/g, "");
  if (!clean) return null;
  if (/^-?\d{1,3}(\.\d{3})+$/.test(clean)) return undefined; // "1.234": migliaia o decimali?
  const normalized = clean.includes(",") ? clean.replace(/\./g, "").replace(",", ".") : clean;
  return /^-?\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : undefined;
}

export const numberToText = (value: number | null | undefined): string =>
  value === null || value === undefined ? "" : String(value).replace(".", ",");
