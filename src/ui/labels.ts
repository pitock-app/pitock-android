import type { components } from "@/lib/schema";

type S = components["schemas"];

// Testi copiati da pitock-web/src/lib/i18n/it.ts (categories, avoidability, paymentMethods,
// aiProviders, receiptStatuses, receiptSources, reconciliation.kinds).

export const CATEGORY_LABEL: Record<S["Category"], string> = {
  alimentari: "Alimentari",
  ristorazione: "Ristorazione",
  trasporti: "Trasporti",
  carburante: "Carburante",
  salute: "Salute",
  casa: "Casa",
  abbigliamento: "Abbigliamento",
  tecnologia: "Tecnologia",
  svago: "Svago",
  servizi: "Servizi",
  igiene: "Igiene personale",
  altro: "Altro",
};

export const AVOIDABILITY_LABEL: Record<S["Avoidability"], string> = {
  essenziale: "Essenziale",
  utile: "Utile",
  superfluo: "Superfluo",
};

export const PAYMENT_METHOD_LABEL: Record<S["PaymentMethod"], string> = {
  contanti: "Contanti",
  carta: "Carta di credito",
  bancomat: "Bancomat",
  altro: "Altro",
  sconosciuto: "Non indicato",
};

export const PROVIDER_LABEL: Record<S["Provider"], string> = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  openrouter: "OpenRouter",
};

export const RECEIPT_STATUS_LABEL: Record<S["ReceiptStatus"], string> = {
  pending_upload: "Caricamento incompleto",
  uploaded: "In coda",
  processing: "In elaborazione",
  extracted: "Pronto",
  failed: "Errore",
};

/** La web ha anche `bank: "Conto"` per le voci da estratto conto (non è un ReceiptSource). */
export const RECEIPT_SOURCE_LABEL: Record<S["ReceiptSource"] | "bank", string> = {
  camera: "Foto",
  file: "File",
  manual: "Manuale",
  bank: "Conto",
};

export const ACCOUNT_KIND_LABEL: Record<S["BankAccountKind"], string> = {
  bank: "Conto corrente",
  credit_card: "Carta di credito (saldo mensile)",
  wallet: "Revolut, PayPal, Satispay, prepagata",
};
