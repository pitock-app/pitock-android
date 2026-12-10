import { describe, expect, it } from "vitest";
import {
  emptyManualItem, formItemsMismatch, manualFormDefaults, totalFromItems, validateManualForm,
} from "@/lib/receipt-form";

const now = new Date("2026-11-30T17:45:00Z");
const valid = () => ({
  ...manualFormDefaults(now),
  merchantName: " Bar ", total: "3,50", category: "ristorazione" as const, paymentMethod: "carta" as const,
});

describe("form manuale come la web", () => {
  it("valori iniziali: ora di Roma, select vuote, EUR, nessuna riga", () => {
    expect(manualFormDefaults(now)).toMatchObject({
      day: "2026-11-30", time: "18:45", category: null, paymentMethod: null, currency: "EUR", items: [],
    });
  });

  it("errori per campo con i messaggi della web", () => {
    const res = validateManualForm(
      {
        ...manualFormDefaults(now), time: "", total: "3,555", currency: "EU", taxTotal: "x",
        items: [{ ...emptyManualItem(), quantity: "1,2345", vatRate: "101" }],
      },
      now.getTime(),
    );
    expect(res).toEqual({
      ok: false,
      errors: {
        merchantName: "Inserisci il nome dell'esercente.",
        purchasedAt: "Inserisci data e ora.",
        total: "Massimo 2 decimali.",
        currency: "Usa un codice di 3 lettere, es. EUR.",
        category: "Scegli una categoria.",
        paymentMethod: "Scegli un metodo di pagamento.",
        taxTotal: "Importo non valido: usa il formato 12,50.",
        "items.0.description": "Inserisci la descrizione della riga.",
        "items.0.quantity": "Massimo 3 decimali.",
        "items.0.vatRate": "L'aliquota deve essere tra 0 e 100.",
      },
    });
    expect(validateManualForm({ ...valid(), total: "" }, now.getTime())).toMatchObject({
      errors: { total: "Inserisci il totale." },
    });
    expect(validateManualForm({ ...valid(), time: "19:00" }, now.getTime())).toMatchObject({
      errors: { purchasedAt: "La data non può essere nel futuro." },
    });
  });

  it("corpo della richiesta senza campi vuoti", () => {
    const res = validateManualForm(
      { ...valid(), currency: "eur", items: [{ ...emptyManualItem(), description: "Caffè", amount: "1,20" }] },
      now.getTime(),
    );
    expect(res).toEqual({
      ok: true,
      input: {
        merchantName: "Bar", purchasedAt: "2026-11-30T18:45:00+01:00", total: 3.5, currency: "EUR",
        category: "ristorazione", paymentMethod: "carta", items: [{ description: "Caffè", amount: 1.2 }],
      },
    });
  });

  it("quadratura righe/totale", () => {
    const items = [
      { ...emptyManualItem(), amount: "1,20" },
      { ...emptyManualItem(), quantity: "2", unitPrice: "1,10" },
      { ...emptyManualItem(), unitPrice: "0,50" },
    ];
    expect(totalFromItems(items)).toBe(3.9);
    expect(totalFromItems([emptyManualItem()])).toBeNull();
    expect(formItemsMismatch({ total: "3,92", items })).toBeNull();
    expect(formItemsMismatch({ total: "4,00", items })).toEqual({ total: 4, sum: 3.9, difference: -0.1 });
  });
});
