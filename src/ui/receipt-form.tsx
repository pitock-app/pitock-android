import { useState } from "react";
import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { Icon } from "./icons";
import { Button, DateField, ErrorText, Field, Row, Txt } from "./components";
import { SelectField } from "./dash";
import { useTheme } from "./theme";
import { AVOIDABILITIES, CATEGORIES, PAYMENT_METHODS, SIZE_UNITS } from "@/lib/format";
import { emptyItem, type ItemForm, type ReceiptForm } from "@/lib/receipt-form";
import { capitalize, parseNumber } from "@/lib/format";

const opts = (list: readonly string[], labels?: Record<string, string>) =>
  list.map((value) => ({ value, label: labels?.[value] ?? capitalize(value) }));

/** Modulo condiviso tra inserimento manuale e correzione. `onSave` può lanciare errori. */
/** Indietro come sul sito: l'header dello stack è nascosto. */
export function BackLink() {
  const t = useTheme();
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button" onPress={() => router.back()}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44 }}
    >
      <Icon name="arrow-left" size={18} color={t.text} />
      <Txt>Indietro</Txt>
    </Pressable>
  );
}

export function ReceiptFormView({
  initial, onSave, editing, submitLabel = "Salva modifiche",
}: {
  initial: ReceiptForm; onSave: (form: ReceiptForm) => Promise<void>; editing?: boolean;
  submitLabel?: string;
}) {
  const t = useTheme();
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

  const sum = () => {
    const total = form.items.reduce((acc, i) => acc + (parseNumber(i.amount) ?? 0), 0);
    set({ total: String(Math.round(total * 100) / 100).replace(".", ",") });
  };

  return (
    <View style={{ gap: 16 }}>
      <Field
        label="Esercente" value={form.merchantName} maxLength={200}
        onChangeText={(merchantName) => set({ merchantName })}
      />
      <DateField
        label="Data e ora" value={form.day} clearable={editing} onChange={(day) => set({ day })}
      />
      <Field
        label="Ora (HH:MM, facoltativa)" value={form.time} maxLength={5} placeholder="14:30"
        autoCorrect={false} onChangeText={(time) => set({ time })}
      />
      <Row>
        <Field label="Totale" value={form.total} {...numeric} onChangeText={(total) => set({ total })} />
        <Field
          label="Valuta" value={form.currency} maxLength={3} autoCapitalize="characters"
          onChangeText={(currency) => set({ currency })}
        />
      </Row>
      <Txt size={12} tone="muted">Usa la virgola per i decimali, es. 12,50.</Txt>
      <SelectField
        label="Categoria" noAll allLabel="Nessuna" value={form.category}
        options={opts(CATEGORIES)} onChange={(category) => set({ category: category as ReceiptForm["category"] })}
      />
      <SelectField
        label="Evitabilità (facoltativo)" allLabel="Non classificato" value={form.avoidability}
        options={opts(AVOIDABILITIES)}
        onChange={(avoidability) => set({ avoidability: avoidability as ReceiptForm["avoidability"] })}
      />
      <SelectField
        label="Metodo di pagamento" noAll allLabel="Nessuno" value={form.paymentMethod}
        options={opts(PAYMENT_METHODS)}
        onChange={(paymentMethod) => set({ paymentMethod: paymentMethod as ReceiptForm["paymentMethod"] })}
      />
      <Row>
        <Field
          label="Insegna" value={form.merchantBrand} maxLength={100}
          onChangeText={(merchantBrand) => set({ merchantBrand })}
        />
        <Field
          label="Partita IVA (facoltativo)" value={form.merchantVat} maxLength={32}
          onChangeText={(merchantVat) => set({ merchantVat })}
        />
      </Row>
      {editing ? (
        <Field
          label="Indirizzo" value={form.merchantAddress} maxLength={500}
          onChangeText={(merchantAddress) => set({ merchantAddress })}
        />
      ) : null}
      <Field
        label="IVA totale (facoltativo)" value={form.taxTotal} {...numeric}
        onChangeText={(taxTotal) => set({ taxTotal })}
      />
      <Field
        label="Note (facoltativo)" value={form.notes} maxLength={2000} multiline
        onChangeText={(notes) => set({ notes })}
      />
      <View style={{ gap: 4 }}>
        <Txt bold size={18}>Righe</Txt>
        <Txt size={14} tone="muted">Facoltative: i singoli articoli dello scontrino.</Txt>
      </View>
      {form.items.map((item, i) => (
        <View
          key={i}
          style={{ gap: 12, padding: 12, borderWidth: 1, borderColor: t.border, borderRadius: 12, backgroundColor: t.soft }}
        >
          <Field
            label="Descrizione" value={item.description} maxLength={500}
            onChangeText={(description) => setItem(i, { description })}
          />
          <SelectField
            label="Categoria prodotto" allLabel="Come lo scontrino" value={item.category}
            options={opts(CATEGORIES)}
            onChange={(category) => setItem(i, { category: category as ItemForm["category"] })}
          />
          <SelectField
            label="Evitabilità" allLabel="Non classificato" value={item.avoidability}
            options={opts(AVOIDABILITIES)}
            onChange={(avoidability) => setItem(i, { avoidability: avoidability as ItemForm["avoidability"] })}
          />
          <Row>
            <Field label="Quantità" value={item.quantity} {...numeric} onChangeText={(quantity) => setItem(i, { quantity })} />
            <Field label="Prezzo unitario" value={item.unitPrice} {...numeric} onChangeText={(unitPrice) => setItem(i, { unitPrice })} />
          </Row>
          <Row>
            <Field label="Importo" value={item.amount} {...numeric} onChangeText={(amount) => setItem(i, { amount })} />
            <Field label="Aliquota IVA %" value={item.vatRate} {...numeric} onChangeText={(vatRate) => setItem(i, { vatRate })} />
          </Row>
          <Row>
            <Field label="Marca" value={item.brand} maxLength={100} onChangeText={(brand) => setItem(i, { brand })} />
            <Field label="Formato" value={item.size} {...numeric} onChangeText={(size) => setItem(i, { size })} />
          </Row>
          <SelectField
            label="Unità del formato" allLabel="Nessuna" value={item.sizeUnit}
            options={opts(SIZE_UNITS, { g: "g", kg: "kg", ml: "ml", cl: "cl", l: "l", pz: "pz" })}
            onChange={(sizeUnit) => setItem(i, { sizeUnit: sizeUnit as ItemForm["sizeUnit"] })}
          />
          <Button
            kind="danger" title={`Elimina riga ${i + 1}`}
            onPress={() => set({ items: form.items.filter((_, index) => index !== i) })}
          />
        </View>
      ))}
      {form.items.length < 500 ? (
        <Button kind="secondary" title="Aggiungi riga" onPress={() => set({ items: [...form.items, emptyItem()] })} />
      ) : null}
      {form.items.length ? <Button kind="secondary" title="Calcola totale dalle righe" onPress={sum} /> : null}
      <ErrorText error={error} />
      <Button title={submitLabel} busy={busy} onPress={() => void save()} />
    </View>
  );
}
