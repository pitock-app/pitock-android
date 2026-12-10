import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { Button, Input, Select } from "./components";
import { Dialog, DialogActions } from "./dialog";
import { AVOIDABILITY_LABEL, CATEGORY_LABEL } from "./labels";
import { toast } from "./toast";
import { useTheme } from "./theme";
import { tokens } from "./tokens";
import { NO_STORE, type Line } from "@/lib/analytics";
import { api } from "@/lib/api";
import { BANK_PREFIX } from "@/lib/bank";
import { unwrap } from "@/lib/client";
import { AVOIDABILITIES, CATEGORIES } from "@/lib/format";

/** Cosa mostra il grafico da cui si arriva: la voce lo può cambiare. */
export type EntryEdit = "category" | "avoidability" | "merchant";

type Target = { target: "item" | "receipt" | "bank"; id: string };

/** Lo scontrino o il movimento del conto: lì stanno l'esercente e la cancellazione intera. */
const receiptTarget = (l: Line): Target =>
  l.source === "bank"
    ? { target: "bank", id: l.receiptId.slice(BANK_PREFIX.length) }
    : { target: "receipt", id: l.receiptId };
const itemTarget = (l: Line): Target =>
  l.item ? { target: "item", id: l.item.id } : receiptTarget(l);

const CHANGE_ERROR = "Non sono riuscito a salvare la modifica. Riprova.";

/** Cestino con conferma (DeleteEntryButton): niente per sconti e resto, che non sono spese a sé. */
function DeleteButton({ line, label }: { line: Line; label: string }) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const remove = useMutation({
    mutationFn: () => unwrap(api.DELETE("/v1/entries/{target}/{id}", { params: { path: itemTarget(line) } })),
    onSuccess: () => {
      setOpen(false);
      toast.success("Voce eliminata");
      void client.invalidateQueries();
    },
    onError: () => toast.error("Non sono riuscito a eliminare la voce. Riprova."),
  });
  if (line.kind === "rest") return null;
  return (
    <>
      <Button
        variant="ghost" size="icon" icon="trash" accessibilityLabel={`Elimina ${label}`}
        style={{ width: 44, height: 44 }} onPress={() => setOpen(true)}
      />
      <Dialog open={open} onClose={() => setOpen(false)} title="Eliminare questa voce?"
        description={
          line.kind === "item"
            ? "La riga sparisce dallo scontrino e il totale scende del suo importo. Non si può annullare."
            : line.source === "bank"
              ? "Il movimento viene eliminato dal conto. Se ricarichi un estratto che lo contiene, torna."
              : "Lo scontrino viene eliminato con il suo file. Non si può annullare."
        }
      >
        <DialogActions
          kind="danger" cancel="Annulla" confirm={remove.isPending ? "Elimino…" : "Elimina"}
          busy={remove.isPending} onCancel={() => setOpen(false)} onConfirm={() => remove.mutate()}
        />
      </Dialog>
    </>
  );
}

/**
 * Azioni di una voce dalla dashboard (EntryActions): tendina categoria o evitabilità (w-32, h-11),
 * oppure campo dell'esercente (si salva uscendo dal campo o con Invio), e cestino con conferma.
 */
export function LineActions({ line, label, edit }: { line: Line; label: string; edit: EntryEdit }) {
  const th = useTheme();
  const client = useQueryClient();
  const [name, setName] = useState(line.store === NO_STORE ? "" : line.store);
  const done = () => client.invalidateQueries();
  const patch = useMutation({
    mutationFn: (body: { category?: Line["category"]; merchantName?: string }) => {
      const t = body.merchantName ? receiptTarget(line) : itemTarget(line);
      return unwrap(api.PATCH("/v1/entries/{target}/{id}", { params: { path: t }, body }));
    },
    onSuccess: done,
  });
  const level = useMutation({
    mutationFn: (avoidability: Line["avoidability"]) =>
      unwrap(api.PUT("/v1/avoidability", { body: { ...itemTarget(line), avoidability } })),
    onSuccess: done,
  });
  const saveName = () => {
    const merchantName = name.trim();
    if (!merchantName || merchantName === line.store) return setName(line.store === NO_STORE ? "" : line.store);
    patch.mutate({ merchantName }, {
      onSuccess: () => toast.success(`Esercente rinominato in «${merchantName}»`),
      onError: () => { setName(line.store === NO_STORE ? "" : line.store); toast.error(CHANGE_ERROR); },
    });
  };
  const setLevel = (value: Line["avoidability"], previous: Line["avoidability"]) =>
    level.mutate(value, {
      onSuccess: () =>
        toast.success(`«${label}» spostato in ${value ? AVOIDABILITY_LABEL[value] : "Non classificato"}`, {
          action: { label: "Annulla", onClick: () => level.mutate(previous) },
        }),
      onError: () => toast.error("Non sono riuscito a cambiare l'evitabilità. Riprova."),
    });
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      {edit === "category" ? (
        <Select
          look="compact" accessibilityLabel={`Categoria di ${label}`} value={line.category} disabled={patch.isPending}
          options={CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))}
          onChange={(category) =>
            patch.mutate({ category }, {
              onSuccess: () => toast.success(`«${label}» spostato in ${CATEGORY_LABEL[category]}`),
              onError: () => toast.error(CHANGE_ERROR),
            })
          }
        />
      ) : edit === "avoidability" ? (
        <Select
          look="compact" accessibilityLabel={`Evitabilità di ${label}`} value={line.avoidability ?? ""}
          disabled={level.isPending}
          options={[
            ...(line.avoidability === null ? [{ value: "", label: "Scegli…" }] : []),
            ...AVOIDABILITIES.map((l) => ({ value: l as string, label: AVOIDABILITY_LABEL[l] })),
          ]}
          onChange={(v) => v && setLevel(v as Line["avoidability"], line.avoidability)}
        />
      ) : (
        <Input
          accessibilityLabel={`Esercente di ${label}`} value={name} onChangeText={setName} maxLength={200}
          autoCorrect={false} editable={!patch.isPending} onBlur={saveName}
          height={44} style={{ width: 128, borderRadius: tokens.radius.xl, backgroundColor: th.card }}
          inputStyle={{ ...tokens.text.sm, paddingHorizontal: 8 }}
        />
      )}
      <DeleteButton line={line} label={label} />
    </View>
  );
}
