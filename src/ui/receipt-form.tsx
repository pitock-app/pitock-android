import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Pressable } from "react-native";
import { View } from "react-native";
import { Button, Callout, DateField, Field, Select, Txt, type Focusable } from "./components";
import { Disclosure } from "./disclosure";
import { Icon as LucideIcon } from "./icons";
import { AVOIDABILITY_LABEL, CATEGORY_LABEL, PAYMENT_METHOD_LABEL } from "./labels";
import { toast, type ToastOptions } from "./toast";
import { useTheme } from "./theme";
import { alpha, tokens } from "./tokens";
import { errorMessage } from "@/lib/errors";
import type { components } from "@/lib/schema";
import {
  emptyManualItem, formItemsMismatch, totalFromItems, validateManualForm, type ItemForm, type ReceiptForm,
} from "@/lib/receipt-form";
import { avoidabilities, categories, paymentMethods } from "@/lib/shared/enums";
import { formatAmountInput, formatCurrency } from "@/lib/shared/format";

type S = components["schemas"];

/** Fase di "Salva modifiche" nel dettaglio: salvataggio, poi rilancio dell'estrazione. */
export type SavePhase = "idle" | "saving" | "reextracting";

const choose = (labels: Record<string, string>, list: readonly string[], first: string) => [
  { value: "", label: first },
  ...list.map((value) => ({ value, label: labels[value]! })),
];
const CATEGORY_OPTIONS = choose(CATEGORY_LABEL, categories, "Scegli…");
const ITEM_CATEGORY_OPTIONS = choose(CATEGORY_LABEL, categories, "Come lo scontrino");
const AVOIDABILITY_OPTIONS = choose(AVOIDABILITY_LABEL, avoidabilities, "Non indicata");
const PAYMENT_OPTIONS = choose(PAYMENT_METHOD_LABEL, paymentMethods, "Scegli…");

/** Sezione ripiegabile in modifica; nell'inserimento manuale è un semplice blocco, senza titolo. */
function Section({
  title, badge, edit, open, onOpenChange, children,
}: { title: string; badge?: string; edit?: boolean; open: boolean; onOpenChange: (o: boolean) => void; children: React.ReactNode }) {
  if (!edit) {
    return (
      <View style={{ gap: 12 }}>
        {title === "Righe" ? <Txt weight="semibold">Righe</Txt> : null}
        {children}
      </View>
    );
  }
  return <Disclosure title={title} badge={badge} open={open} onOpenChange={onOpenChange}>{children}</Disclosure>;
}

/** Indietro come la web (useBack): torna indietro, o all'elenco se non c'è una schermata precedente. */
export function BackLink() {
  const router = useRouter();
  return (
    <Button
      variant="ghost" icon="arrow-left" style={{ height: 44, alignSelf: "flex-start", marginLeft: -8, marginBottom: 8 }}
      onPress={() => (router.canGoBack() ? router.back() : router.replace("/receipts"))}
    >
      Indietro
    </Button>
  );
}

/**
 * Form di scontrino condiviso da correzione (ExtractionForm) e inserimento manuale (ManualEntryForm).
 * Validazione come la web (`validateManualForm`): gli errori compaiono al primo invio e poi si
 * aggiornano a ogni modifica. `onSave` riceve il form e il corpo già validato; se lancia, l'errore
 * compare sotto il pulsante. `savedAction`: azione del toast di salvataggio (funzione: valutata
 * quando parte il toast, dopo `onSave`). `onChange`: modifica
 * di un campo da parte dell'utente (l'evento `change` del `<form>`: non aggiungere o togliere righe
 * né "Calcola totale").
 */
export function ReceiptFormView({
  initial, onSave, mode = "manual", submitLabel, savedMessage, savedAction, onChange, autoFocus, phase = "idle",
}: {
  initial: ReceiptForm;
  onSave: (form: ReceiptForm, input: S["ManualReceiptInput"]) => Promise<ReceiptForm | void>;
  /** "edit": "Salva modifiche" / "Modifiche salvate."; "manual": "Salva scontrino" / "Scontrino salvato.". */
  mode?: "edit" | "manual";
  submitLabel?: string;
  savedMessage?: string | (() => string);
  /** Fase esterna (dettaglio): blocca il pulsante e ne cambia il testo. */
  phase?: SavePhase;
  savedAction?: ToastOptions["action"] | (() => ToastOptions["action"]);
  onChange?: () => void;
  /** Focus sull'Esercente all'apertura (link "Correggi"). */
  autoFocus?: boolean;
}) {
  const t = useTheme();
  const edit = mode === "edit";
  const [form, setForm] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Una sola riga aperta alla volta (solo nel dettaglio).
  const [open, setOpen] = useState<number | null>(null);
  // In modifica le sezioni partono chiuse (come la web); nell'inserimento manuale restano aperte.
  const [rowsOpen, setRowsOpen] = useState(!edit);
  const [dataOpen, setDataOpen] = useState(!edit || !!autoFocus);
  const pending = busy || phase !== "idle";
  const update = (patch: Partial<ReceiptForm>) => setForm((old) => ({ ...old, ...patch }));
  const set = (patch: Partial<ReceiptForm>) => {
    update(patch);
    onChange?.();
  };
  const setItem = (index: number, patch: Partial<ItemForm>) => {
    setForm((old) => ({ ...old, items: old.items.map((item, i) => (i === index ? { ...item, ...patch } : item)) }));
    onChange?.();
  };

  const refs = useRef<Record<string, Focusable | null>>({});
  const reg = (key: string) => ({ ref: (el: Focusable | null) => { refs.current[key] = el; } });
  const validation = validateManualForm(form);
  const errors = submitted && !validation.ok ? validation.errors : {};
  const mismatch = formItemsMismatch(form);

  const computeTotal = () => {
    const total = totalFromItems(form.items);
    if (total === null) return toast.info("Nessuna riga con un importo da sommare.");
    update({ total: formatAmountInput(total) });
  };

  const save = async () => {
    setSubmitted(true);
    if (!validation.ok) {
      // Come react-hook-form: focus sul primo campo con errore, in ordine di registrazione.
      const order = ["merchantName", "purchasedAt", "total", "currency", "category", "paymentMethod", "merchantVat", "taxTotal", "notes"];
      const rows = form.items.flatMap((_, i) => ["description", "category", "quantity", "unitPrice", "amount", "vatRate"].map((f) => `items.${i}.${f}`));
      // Le righe chiuse non hanno campi montati: si aprono e il focus va dopo il ridisegno.
      const first = [...order, ...rows].find((k) => validation.errors[k] && (refs.current[k] || k.startsWith("items.")));
      if (first?.startsWith("items.") && edit) {
        const index = Number(first.split(".")[1]);
        setRowsOpen(true);
        setOpen(index);
        setTimeout(() => refs.current[first]?.focus(), 50);
      } else if (first && edit) {
        setDataOpen(true);
        setTimeout(() => refs.current[first]?.focus(), 50);
      } else if (first) refs.current[first]?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const next = await onSave(form, validation.input);
      if (next) {
        setForm(next);
        setSubmitted(false);
      }
      toast.success((typeof savedMessage === "function" ? savedMessage() : savedMessage) ?? (edit ? "Modifiche salvate." : "Scontrino salvato."), {
        action: typeof savedAction === "function" ? savedAction() : savedAction,
      });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const decimal = { keyboardType: "decimal-pad", autoComplete: "off" } as const;
  const dateValue = form.day && form.time ? `${form.day}T${form.time}` : form.day;

  const fieldsBlock = (
      <Section title="Dati dello scontrino" edit={edit} open={dataOpen} onOpenChange={setDataOpen}>
      <View style={{ gap: 16 }}>
        <Field
          {...reg("merchantName")} label="Esercente" value={form.merchantName} error={errors.merchantName} autoFocus={autoFocus}
          autoComplete="organization" onChangeText={(merchantName) => set({ merchantName })}
        />
        <DateField
          {...reg("purchasedAt")} label="Data e ora" mode="datetime" value={dateValue} error={errors.purchasedAt}
          onChange={(v) => { const [day = "", time = ""] = v.split("T"); set({ day, time }); }}
        />
        <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
          <Field
            {...reg("total")} label="Totale" hint="Usa la virgola per i decimali, es. 12,50." placeholder="0,00" value={form.total}
            error={errors.total} {...decimal} style={{ flex: 1 }} onChangeText={(total) => set({ total })}
          />
          <Field
            {...reg("currency")} label="Valuta" value={form.currency} error={errors.currency} maxLength={3} autoCapitalize="characters"
            autoComplete="off" style={{ width: 96 }} onChangeText={(currency) => set({ currency: currency.toUpperCase() })}
          />
        </View>
        <Field label="Categoria" error={errors.category}>
          {(c) => (
            <Select
              {...c} {...reg("category")} value={form.category ?? ""} options={CATEGORY_OPTIONS}
              onChange={(v) => set({ category: (v || null) as ReceiptForm["category"] })}
            />
          )}
        </Field>
        <Field label="Evitabilità" labelSuffix="facoltativo">
          {(c) => (
            <Select
              {...c} value={form.avoidability ?? ""} options={AVOIDABILITY_OPTIONS}
              onChange={(v) => set({ avoidability: (v || null) as ReceiptForm["avoidability"] })}
            />
          )}
        </Field>
        <Field label="Metodo di pagamento" error={errors.paymentMethod}>
          {(c) => (
            <Select
              {...c} {...reg("paymentMethod")} value={form.paymentMethod ?? ""} options={PAYMENT_OPTIONS}
              onChange={(v) => set({ paymentMethod: (v || null) as ReceiptForm["paymentMethod"] })}
            />
          )}
        </Field>
        <Field
          {...reg("merchantVat")} label="Partita IVA" labelSuffix="facoltativo" value={form.merchantVat} error={errors.merchantVat}
          autoComplete="off" onChangeText={(merchantVat) => set({ merchantVat })}
        />
        <Field
          {...reg("taxTotal")} label="IVA totale" labelSuffix="facoltativo" placeholder="0,00" value={form.taxTotal}
          error={errors.taxTotal} {...decimal} onChangeText={(taxTotal) => set({ taxTotal })}
        />
        <Field
          {...reg("notes")} label="Note" labelSuffix="facoltativo" value={form.notes} error={errors.notes} multiline
          onChangeText={(notes) => set({ notes })}
        />
      </View>
      </Section>
  );
  const calcBlock = (
    <View style={{ gap: 12 }}>
      {mismatch ? (
        <Callout>
          {`La somma delle righe (${formatCurrency(mismatch.sum)}) non coincide con il totale (${formatCurrency(mismatch.total)}): differenza di ${formatCurrency(Math.abs(mismatch.difference))}. Controlla che non manchino righe o che non ce ne siano di ripetute, oppure usa "Calcola totale dalle righe".`}
        </Callout>
      ) : null}
        <Button variant="outline" icon="calculator" style={{ height: 44 }} onPress={computeTotal}>
          Calcola totale dalle righe
        </Button>
    </View>
  );

  const rowsBlock = (
      <Section title="Righe" badge={String(form.items.length)} edit={edit} open={rowsOpen} onOpenChange={setRowsOpen}>
        <Txt size="sm" tone="muted" style={{ marginTop: -4 }}>Facoltative: i singoli articoli dello scontrino.</Txt>
        {form.items.map((item, i) => {
          const at = `items.${i}.`;
          const price = item.unitPrice.trim()
            ? (item.quantity.trim() ? `${item.quantity.trim()} × ${item.unitPrice.trim()} €` : `Prezzo unitario ${item.unitPrice.trim()} €`)
            : "Prezzo unitario non indicato";
          const dot = { essenziale: "#2f9e5b", utile: "#3b7ddd", superfluo: "#e8930c" }[item.avoidability ?? "" as "utile"] ?? "#a5a5ad";
          if (edit && open !== i) {
            return (
              <Pressable
                key={i} accessibilityRole="button" accessibilityState={{ expanded: false }} accessibilityLabel={`Riga ${i + 1}`}
                onPress={() => setOpen(i)}
                style={{ minHeight: 44, flexDirection: "row", gap: 12, padding: 16, borderWidth: 1, borderColor: t.border, borderRadius: 20, backgroundColor: t.card }}
              >
                <View style={{ flex: 1, gap: 5 }}>
                  <Txt weight="semibold" style={{ fontSize: 17, lineHeight: 22 }}>{item.description.trim() || "Nuova riga"}</Txt>
                  <Txt tone="muted" style={{ fontSize: 15, lineHeight: 20, fontVariant: ["tabular-nums"] }}>
                    {price}{item.vatRate.trim() ? ` · IVA ${item.vatRate.trim()}%` : ""}
                  </Txt>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 7 }}>
                    <Txt size="sm" tone="muted">{item.category ? CATEGORY_LABEL[item.category] : "Come lo scontrino"}</Txt>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} />
                    <Txt size="sm" tone="muted">{item.avoidability ? AVOIDABILITY_LABEL[item.avoidability] : "Non indicata"}</Txt>
                  </View>
                </View>
                <Txt weight="semibold" style={{ fontSize: 17, lineHeight: 22, fontVariant: ["tabular-nums"] }}>
                  {item.amount.trim() ? `${item.amount.trim()} €` : "–"}
                </Txt>
              </Pressable>
            );
          }
          return (
            <View
              key={i} accessibilityLabel={`Riga ${i + 1}`} accessibilityState={edit ? { expanded: true } : undefined}
              style={{
                gap: 12, padding: 12, borderWidth: 1, borderColor: t.border, borderRadius: tokens.radius.lg,
                backgroundColor: alpha(t.soft, 0.4),
              }}
            >
              <Field
                {...reg(`${at}description`)} label="Descrizione" value={item.description} error={errors[`${at}description`]}
                onChangeText={(description) => setItem(i, { description })}
              />
              <Field label="Categoria prodotto" error={errors[`${at}category`]}>
                {(c) => (
                  <Select
                    {...c} {...reg(`${at}category`)} value={item.category ?? ""} options={ITEM_CATEGORY_OPTIONS}
                    onChange={(v) => setItem(i, { category: (v || null) as ItemForm["category"] })}
                  />
                )}
              </Field>
              <Field label="Evitabilità">
                {(c) => (
                  <Select
                    {...c} value={item.avoidability ?? ""} options={AVOIDABILITY_OPTIONS}
                    onChange={(v) => setItem(i, { avoidability: (v || null) as ItemForm["avoidability"] })}
                  />
                )}
              </Field>
              <Field
                {...reg(`${at}quantity`)} label="Quantità" value={item.quantity} error={errors[`${at}quantity`]} keyboardType="decimal-pad"
                onChangeText={(quantity) => setItem(i, { quantity })}
              />
              <Field
                {...reg(`${at}unitPrice`)} label="Prezzo unitario" value={item.unitPrice} error={errors[`${at}unitPrice`]} keyboardType="decimal-pad"
                onChangeText={(unitPrice) => setItem(i, { unitPrice })}
              />
              <Field
                {...reg(`${at}amount`)} label="Importo" value={item.amount} error={errors[`${at}amount`]} keyboardType="decimal-pad"
                onChangeText={(amount) => setItem(i, { amount })}
              />
              <Field
                {...reg(`${at}vatRate`)} label="Aliquota IVA %" value={item.vatRate} error={errors[`${at}vatRate`]} keyboardType="decimal-pad"
                onChangeText={(vatRate) => setItem(i, { vatRate })}
              />
              <View style={{ flexDirection: "row", gap: 8 }}>
                {edit ? <Button variant="outline" style={{ height: 44 }} onPress={() => setOpen(null)}>Chiudi</Button> : null}
                <Button
                  variant="ghost" size={edit ? "default" : "icon"} icon="trash" accessibilityLabel={`Rimuovi la riga ${i + 1}`}
                  style={edit ? { height: 44 } : { width: 44, height: 44, alignSelf: "flex-start" }}
                  onPress={() => { if (edit) setOpen(null); update({ items: form.items.filter((_, index) => index !== i) }); }}
                >
                  {edit ? "Rimuovi la riga" : undefined}
                </Button>
              </View>
            </View>
          );
        })}
        <Button
            variant="outline" icon="plus" style={{ height: 44, alignSelf: "flex-start" }}
            onPress={() => {
              // Una riga nuova si apre subito.
              if (edit) setOpen(form.items.length);
              update({ items: [...form.items, emptyManualItem()] });
            }}
          >
            Aggiungi riga
          </Button>
        </Section>
  );

  return (
    <View style={{ gap: 24 }}>
      {edit ? rowsBlock : fieldsBlock}
      {edit ? calcBlock : null}
      {edit ? fieldsBlock : rowsBlock}
      {edit ? null : calcBlock}
      <View style={{ gap: 12, borderTopWidth: 1, borderTopColor: t.border, paddingTop: 16 }}>
        {/* h-11 px-6; Save solo in ExtractionForm (ManualEntryForm non ha icona). */}
        <Button brand icon={edit ? "save" : undefined} px={24} style={{ height: 44 }} disabled={pending} onPress={() => void save()}>
          {phase === "reextracting" ? "Rilancio estrazione…" : busy || phase === "saving" ? "Salvataggio…" : (submitLabel ?? (edit ? "Salva modifiche" : "Salva scontrino"))}
        </Button>
      </View>
      {error ? (
        <View accessibilityRole="alert" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {edit ? <LucideIcon name="triangle-alert" size={16} color={t.destructive} /> : null}
          <Txt size="sm" tone="danger" style={{ flex: 1 }}>{error}</Txt>
        </View>
      ) : null}
    </View>
  );
}
