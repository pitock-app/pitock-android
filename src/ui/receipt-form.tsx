import { useState } from "react";
import { Button, Card, Choice, DateField, ErrorText, Field, Row } from "./components";
import { AVOIDABILITIES, CATEGORIES, PAYMENT_METHODS, SIZE_UNITS } from "@/lib/format";
import { emptyItem, type ItemForm, type ReceiptForm } from "@/lib/receipt-form";

/** Modulo condiviso tra inserimento manuale e correzione. `onSave` può lanciare errori. */
export function ReceiptFormView({
  initial, onSave, editing,
}: { initial: ReceiptForm; onSave: (form: ReceiptForm) => Promise<void>; editing?: boolean }) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<ReceiptForm>) => setForm((old) => ({ ...old, ...patch }));
  const setItem = (index: number, patch: Partial<ItemForm>) =>
    setForm((old) => ({
      ...old,
      items: old.items.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSave(form);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  // Tastiera completa: quella numerica di alcuni telefoni non ha la virgola o il segno meno.
  const numeric = { keyboardType: "default", autoCorrect: false } as const;

  return (
    <>
      <Card title="Scontrino">
        <Field
          label="Negozio" value={form.merchantName} maxLength={200}
          onChangeText={(merchantName) => set({ merchantName })}
        />
        <Row>
          <Field
            label="Insegna" value={form.merchantBrand} maxLength={100}
            onChangeText={(merchantBrand) => set({ merchantBrand })}
          />
          <Field
            label="Partita IVA" value={form.merchantVat} maxLength={32}
            onChangeText={(merchantVat) => set({ merchantVat })}
          />
        </Row>
        {editing ? (
          <Field
            label="Indirizzo" value={form.merchantAddress} maxLength={500}
            onChangeText={(merchantAddress) => set({ merchantAddress })}
          />
        ) : null}
        <DateField
          label="Data" value={form.day} clearable={editing} onChange={(day) => set({ day })}
        />
        <Row>
          <Field
            label="Totale" value={form.total} {...numeric}
            onChangeText={(total) => set({ total })}
          />
          <Field
            label="IVA totale" value={form.taxTotal} {...numeric}
            onChangeText={(taxTotal) => set({ taxTotal })}
          />
          <Field
            label="Valuta" value={form.currency} maxLength={3} autoCapitalize="characters"
            onChangeText={(currency) => set({ currency })}
          />
        </Row>
        <Choice
          label="Categoria" options={CATEGORIES} value={form.category}
          none={editing ? "Nessuna" : undefined} onChange={(category) => set({ category })}
        />
        <Choice
          label="Pagamento" options={PAYMENT_METHODS} value={form.paymentMethod}
          none={editing ? "Nessuno" : undefined}
          onChange={(paymentMethod) => set({ paymentMethod })}
        />
        <Choice
          label="Evitabilità" none="Non classificato" options={AVOIDABILITIES}
          value={form.avoidability} onChange={(avoidability) => set({ avoidability })}
        />
        <Field
          label="Note" value={form.notes} maxLength={2000} multiline
          onChangeText={(notes) => set({ notes })}
        />
      </Card>
      {form.items.map((item, i) => (
        <Card key={i} title={`Riga ${i + 1}`}>
          <Field
            label="Descrizione" value={item.description} maxLength={500}
            onChangeText={(description) => setItem(i, { description })}
          />
          <Row>
            <Field
              label="Quantità" value={item.quantity} {...numeric}
              onChangeText={(quantity) => setItem(i, { quantity })}
            />
            <Field
              label="Prezzo unitario" value={item.unitPrice} {...numeric}
              onChangeText={(unitPrice) => setItem(i, { unitPrice })}
            />
            <Field
              label="Importo" value={item.amount} {...numeric}
              onChangeText={(amount) => setItem(i, { amount })}
            />
            <Field
              label="IVA %" value={item.vatRate} {...numeric}
              onChangeText={(vatRate) => setItem(i, { vatRate })}
            />
            <Field
              label="Marca" value={item.brand} maxLength={100}
              onChangeText={(brand) => setItem(i, { brand })}
            />
            <Field
              label="Formato" value={item.size} {...numeric}
              onChangeText={(size) => setItem(i, { size })}
            />
          </Row>
          <Choice
            label="Unità del formato" none="Nessuna" options={SIZE_UNITS} value={item.sizeUnit}
            labels={{ g: "g", kg: "kg", ml: "ml", cl: "cl", l: "l", pz: "pz" }}
            onChange={(sizeUnit) => setItem(i, { sizeUnit })}
          />
          <Choice
            label="Categoria" none="Come lo scontrino" options={CATEGORIES} value={item.category}
            onChange={(category) => setItem(i, { category })}
          />
          <Choice
            label="Evitabilità" none="Non classificato" options={AVOIDABILITIES}
            value={item.avoidability} onChange={(avoidability) => setItem(i, { avoidability })}
          />
          <Button
            kind="danger"
            title={`Elimina riga ${i + 1}`}
            onPress={() => set({ items: form.items.filter((_, index) => index !== i) })}
          />
        </Card>
      ))}
      {form.items.length < 500 ? (
        <Button
          kind="secondary"
          title="Aggiungi una riga"
          onPress={() => set({ items: [...form.items, emptyItem()] })}
        />
      ) : null}
      <ErrorText error={error} />
      <Button title="Salva" busy={busy} onPress={() => void save()} />
    </>
  );
}
