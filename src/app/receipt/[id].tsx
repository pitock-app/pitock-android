import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Linking } from "react-native";
import {
  Button, Card, Choice, ErrorCard, ErrorText, Field, Line, Loading, Screen, Txt,
} from "@/ui/components";
import { api, type Schemas } from "@/lib/api";
import { unwrap } from "@/lib/client";
import { extractionErrorMessage } from "@/lib/errors";
import {
  capitalize, formatDate, money, percent, PROVIDERS, SOURCE_LABEL, STATUS_LABEL,
} from "@/lib/format";

export default function ReceiptDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const client = useQueryClient();
  const path = { params: { path: { id } } };
  const [showHistory, setShowHistory] = useState(false);
  const [provider, setProvider] = useState<Schemas["Provider"] | null>(null);
  const [model, setModel] = useState("");

  const detail = useQuery({
    queryKey: ["receipt", id],
    queryFn: () => unwrap(api.GET("/v1/receipts/{id}", path)),
    // L'URL firmato del file dura 10 minuti.
    refetchInterval: (query) => {
      const status = query.state.data?.receipt.status;
      return status === "uploaded" || status === "processing" ? 3000 : 8 * 60_000;
    },
  });
  const history = useQuery({
    queryKey: ["history", id],
    queryFn: () => unwrap(api.GET("/v1/receipts/{id}/extractions", path)),
    enabled: showHistory,
  });
  const reextract = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/v1/receipts/{id}/reextract", {
          ...path,
          body: provider && model.trim() ? { provider, model: model.trim() } : {},
        }),
      ),
    onSuccess: () => client.invalidateQueries(),
  });
  const remove = useMutation({
    mutationFn: () => unwrap(api.DELETE("/v1/receipts/{id}", path)),
    onSuccess: () => {
      client.removeQueries({ queryKey: ["receipt", id] });
      router.back();
      void client.invalidateQueries();
    },
  });

  if (detail.isPending) return <Screen><Loading /></Screen>;
  if (!detail.data) {
    return <Screen><ErrorCard error={detail.error} retry={detail.refetch} /></Screen>;
  }
  const { receipt, extraction: e, items, fileUrl, usage } = detail.data;
  const currency = e?.currency ?? "EUR";
  const working = receipt.status === "uploaded" || receipt.status === "processing";
  const canReextract =
    receipt.source !== "manual" && (receipt.status === "extracted" || receipt.status === "failed");

  const confirmDelete = () =>
    Alert.alert("Eliminare lo scontrino?", "Si cancellano anche il file e i dati letti.", [
      { text: "Annulla", style: "cancel" },
      { text: "Elimina", style: "destructive", onPress: () => remove.mutate() },
    ]);
  const confirmReextract = () =>
    Alert.alert("Rielaborare lo scontrino?", "Usa di nuovo l'AI. Le correzioni restano nello storico.", [
      { text: "Annulla", style: "cancel" },
      { text: "Rielabora", onPress: () => reextract.mutate() },
    ]);

  return (
    <Screen onRefresh={() => detail.refetch()}>
      <Card title={e?.merchantName ?? receipt.originalFilename ?? "Scontrino"}>
        {e ? <Txt bold size={30}>{money(e.total, currency)}</Txt> : null}
        <Txt tone="muted">
          {formatDate(e?.purchasedAt ?? receipt.createdAt)} · {SOURCE_LABEL[receipt.source]} ·{" "}
          {STATUS_LABEL[receipt.status]}
        </Txt>
        {working ? <Loading label="Lettura dello scontrino…" /> : null}
        {receipt.status === "failed" ? (
          <ErrorText error={extractionErrorMessage(receipt.errorCode)} />
        ) : null}
      </Card>
      {fileUrl && receipt.mimeType?.startsWith("image/") ? (
        <Image
          source={{ uri: fileUrl, cacheKey: `file-${receipt.id}` }}
          cachePolicy="memory"
          contentFit="contain"
          accessibilityLabel="Immagine dello scontrino"
          style={{ width: "100%", height: 380 }}
        />
      ) : null}
      {fileUrl ? (
        <Button
          kind="secondary"
          title={receipt.mimeType === "application/pdf" ? "Apri il PDF" : "Apri l'immagine intera"}
          onPress={() => void Linking.openURL(fileUrl)}
        />
      ) : null}
      {e ? (
        <Card title="Dati">
          {(
            [
              ["Insegna", e.merchantBrand],
              ["Partita IVA", e.merchantVat],
              ["Indirizzo", e.merchantAddress],
              ["Categoria", e.category && capitalize(e.category)],
              ["Pagamento", e.paymentMethod && capitalize(e.paymentMethod)],
              ["Evitabilità", e.avoidability && capitalize(e.avoidability)],
              ["IVA totale", e.taxTotal === null ? null : money(e.taxTotal, currency)],
              ["Note", e.notes],
              ["Affidabilità della lettura", e.confidence === null ? null : percent(e.confidence)],
              ["Modello", e.model && `${e.provider ?? ""} ${e.model}`.trim()],
              ["Token usati", usage?.totalTokens?.toLocaleString("it-IT")],
              ["Costo AI", usage?.costUsd == null ? null : `${usage.costUsd.toFixed(4)} USD`],
              ["Corretto da te", e.editedByUser ? "Sì" : null],
            ] as [string, string | null | undefined][]
          ).map(([label, value]) =>
            value ? <Line key={label} title={label} detail={value} /> : null,
          )}
          <Button
            title="Correggi"
            onPress={() => router.push({ pathname: "/receipt/edit", params: { id } })}
          />
        </Card>
      ) : null}
      {items.length ? (
        <Card title={`Righe (${items.length})`}>
          {items.map((i) => (
            <Line
              key={i.id}
              title={i.description}
              detail={[
                i.quantity !== null && `${i.quantity.toLocaleString("it-IT")} ×`,
                i.unitPrice !== null && money(i.unitPrice, currency),
                i.category && capitalize(i.category),
                i.avoidability && capitalize(i.avoidability),
              ]
                .filter(Boolean)
                .join(" · ")}
              value={money(i.amount, currency)}
            />
          ))}
        </Card>
      ) : null}
      {canReextract ? (
        <Card
          title="Rielabora"
          hint="Scegli un provider e un modello solo se non vuoi usare quelli delle impostazioni."
        >
          <Choice
            label="Provider" none="Impostazioni" options={PROVIDERS} value={provider}
            onChange={setProvider}
          />
          {provider ? (
            <Field
              label="ID del modello" value={model} onChangeText={setModel} maxLength={200}
              autoCapitalize="none" autoCorrect={false}
            />
          ) : null}
          <ErrorText error={reextract.error} />
          <Button
            kind="secondary" title="Rielabora con l'AI" busy={reextract.isPending}
            disabled={provider !== null && !model.trim()} onPress={confirmReextract}
          />
        </Card>
      ) : null}
      <Card title="Storico delle letture">
        {!showHistory ? (
          <Button
            kind="secondary" title="Mostra lo storico" onPress={() => setShowHistory(true)}
          />
        ) : history.isPending ? (
          <Loading />
        ) : history.isError ? (
          <ErrorCard error={history.error} retry={history.refetch} />
        ) : history.data.items.length === 0 ? (
          <Txt tone="muted">Nessuna lettura.</Txt>
        ) : (
          history.data.items.map((x) => (
            <Line
              key={x.id}
              title={`${formatDate(x.createdAt)}${x.isCurrent ? " · attuale" : ""}`}
              detail={`${x.model ?? "Inserimento manuale"}${x.editedByUser ? " · corretto" : ""}`}
              value={money(x.total, x.currency)}
            />
          ))
        )}
      </Card>
      <ErrorText error={remove.error} />
      <Button
        kind="danger" title="Elimina lo scontrino" busy={remove.isPending}
        onPress={confirmDelete}
      />
    </Screen>
  );
}
