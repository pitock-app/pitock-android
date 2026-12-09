import { expect, it } from "vitest";
import { jpegsToPdf } from "@/lib/pdf";
import { emptyForm, emptyItem, toManualInput, toPatch } from "@/lib/receipt-form";

it("crea un PDF con offset corretti e un JPEG per pagina", () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0x80, 0xff, 0xd9]);
  const pdf = jpegsToPdf([
    { bytes: jpeg, width: 100, height: 200 },
    { bytes: jpeg, width: 100, height: 50 },
  ]);
  const text = Array.from(pdf, (b) => String.fromCharCode(b)).join("");
  expect(text.startsWith("%PDF-1.4")).toBe(true);
  expect(text).toContain("/Count 2");
  expect(text.split("ÿØ\u0080ÿÙ")).toHaveLength(3);
  const xref = Number(/startxref\n(\d+)/.exec(text)![1]);
  expect(text.slice(xref, xref + 4)).toBe("xref");
  const offsets = [...text.slice(xref).matchAll(/^(\d{10}) 00000 n /gm)].map((m) => Number(m[1]));
  expect(offsets).toHaveLength(8);
  offsets.forEach((at, i) => expect(text.slice(at).startsWith(`${i + 1} 0 obj`)).toBe(true));
});

it("converte il modulo e segnala il campo sbagliato", () => {
  const form = { ...emptyForm(), merchantName: " Bar ", day: "2026-11-30", total: "3,50" };
  expect(toManualInput(form)).toMatchObject({
    merchantName: "Bar", purchasedAt: "2026-11-30", total: 3.5, currency: "EUR", items: [],
  });
  expect(() => toManualInput({ ...form, total: "1.234" })).toThrow("Totale");
  expect(() => toManualInput({ ...form, items: [emptyItem()] })).toThrow("Riga 1");
});

it("la correzione conserva l'istante se giorno e ora restano uguali", () => {
  // 17:45 UTC = 18:45 a Roma in novembre: il form mostra l'ora italiana.
  const form = { ...emptyForm(), day: "2026-11-30", time: "18:45" };
  const original = { purchasedAt: "2026-11-30T17:45:00.000Z" };
  expect(toPatch(form, original).purchasedAt).toBe(original.purchasedAt);
  expect(toPatch({ ...form, day: "2026-11-29" }, original).purchasedAt).toMatch(/^2026-11-29/);
  expect(toPatch({ ...form, time: "" }, original).purchasedAt).toBe("2026-11-30");
  expect(toPatch({ ...form, day: "" }, original).purchasedAt).toBeNull();
});
