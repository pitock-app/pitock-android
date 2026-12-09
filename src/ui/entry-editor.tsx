import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, View } from "react-native";
import { Button, Choice, ErrorText, Field, Row } from "./components";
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

/**
 * Modifica di una voce dalla dashboard: categoria, evitabilità o esercente, ed eliminazione.
 * Sconti e resto non si eliminano: sono parte dello scontrino, non una spesa a sé.
 */
export function EntryEditor({
  line, edit, onOpen,
}: { line: Line; edit: EntryEdit; onOpen: () => void }) {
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
  const remove = useMutation({
    mutationFn: () =>
      unwrap(api.DELETE("/v1/entries/{target}/{id}", { params: { path: itemTarget(line) } })),
    onSuccess: done,
  });
  const confirmDelete = () =>
    Alert.alert(
      "Eliminare questa voce?",
      line.kind === "item"
        ? "La riga sparisce dallo scontrino e il totale scende del suo importo."
        : line.source === "bank"
          ? "Il movimento viene eliminato dal conto. Se ricarichi un estratto che lo contiene, torna."
          : "Lo scontrino viene eliminato con il suo file.",
      [
        { text: "Annulla", style: "cancel" },
        { text: "Elimina", style: "destructive", onPress: () => remove.mutate() },
      ],
    );

  return (
    <View style={{ gap: 8, paddingVertical: 8 }}>
      {edit === "category" ? (
        <Choice
          label="Categoria" options={CATEGORIES} value={line.category}
          onChange={(category) => category && patch.mutate({ category })}
        />
      ) : edit === "avoidability" ? (
        <Choice
          label="Evitabilità" none="Non classificato" options={AVOIDABILITIES}
          value={line.avoidability} onChange={(value) => level.mutate(value)}
        />
      ) : (
        <Row>
          <Field
            label="Esercente" value={name} onChangeText={setName} maxLength={200}
            autoCorrect={false}
          />
          <Button
            kind="secondary" title="Rinomina" busy={patch.isPending}
            disabled={!name.trim() || name.trim() === line.store}
            onPress={() => patch.mutate({ merchantName: name.trim() })}
          />
        </Row>
      )}
      <ErrorText error={patch.error ?? level.error ?? remove.error} />
      <Row>
        {line.source === "bank" ? null : (
          <Button kind="secondary" title="Apri scontrino" onPress={onOpen} />
        )}
        {line.kind === "rest" ? null : (
          <Button kind="danger" title="Elimina" busy={remove.isPending} onPress={confirmDelete} />
        )}
      </Row>
    </View>
  );
}
