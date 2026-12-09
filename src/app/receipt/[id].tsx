import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Linking, Pressable, View } from "react-native";
import {
  Badge, Button, Card, ErrorCard, ErrorText, Field, Line, Loading, Screen, Txt,
} from "@/ui/components";
import { Dialog, DialogActions } from "@/ui/dialog";
import { toast, ToastHost } from "@/ui/toast";
import { SelectField } from "@/ui/dash";
import { Icon } from "@/ui/icons";
import { ReceiptFormView } from "@/ui/receipt-form";
import { useTheme } from "@/ui/theme";
import { formFromExtraction, toPatch } from "@/lib/receipt-form";
import { api, type Schemas } from "@/lib/api";
import { unwrap } from "@/lib/client";
import { extractionErrorMessage } from "@/lib/errors";

const LOW_CONFIDENCE = 0.6;
const AI_SETTINGS_CODES = new Set([
  "USER_KEY_MISSING", "USER_KEY_INVALID", "USER_KEY_QUOTA", "PLATFORM_QUOTA_EXCEEDED", "AI_NOT_CONFIGURED",
]);
const OWN_KEY_CODES = new Set(["PLATFORM_QUOTA_EXCEEDED", "AI_NOT_CONFIGURED"]);

function Notice({
  icon, title, error, spin, children,
}: { icon: "warning" | "alert" | "upload"; title: string; error?: boolean; spin?: boolean; children?: React.ReactNode }) {
  const t = useTheme();
  return (
    <View
      accessibilityRole="alert"
      style={{
        flexDirection: "row", gap: 12, padding: 16, borderRadius: 12, borderWidth: 1,
        borderColor: error ? t.danger + "4d" : t.border, backgroundColor: error ? t.dangerSoft : t.soft,
      }}
    >
      {spin ? <ActivityIndicator color={t.muted} /> : <Icon name={icon} size={20} color={error ? t.danger : t.muted} />}
      <View style={{ flex: 1, gap: 8 }}>
        <Txt bold size={14}>{title}</Txt>
        {children}
      </View>
    </View>
  );
}
import {
  capitalize, formatDate, money, PROVIDERS, SOURCE_LABEL, STATUS_LABEL,
} from "@/lib/format";

export default function ReceiptDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const client = useQueryClient();
  const path = { params: { path: { id } } };
  const t = useTheme();
  const [showHistory, setShowHistory] = useState(false);
  const [showReextract, setShowReextract] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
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
  // Suggerimenti dai modelli del provider (serve una chiave salvata): errori ignorati, l'ID resta libero.
  const models = useQuery({
    queryKey: ["models", provider],
    queryFn: () => unwrap(api.GET("/v1/settings/ai/models", { params: { query: { provider: provider! } } })),
    enabled: showReextract && provider !== null,
    retry: false,
  });
  const suggestions = models.data?.models ?? [];
  const reextract = useMutation({
    mutationFn: () =>
      unwrap(
        api.POST("/v1/receipts/{id}/reextract", {
          ...path,
          body: provider && model.trim() ? { provider, model: model.trim() } : {},
        }),
      ),
    onSuccess: () => {
      setShowReextract(false);
      toast("Estrazione rilanciata: i nuovi dati arrivano tra poco.");
      void client.invalidateQueries();
    },
  });
  const remove = useMutation({
    mutationFn: () => unwrap(api.DELETE("/v1/receipts/{id}", path)),
    onSuccess: () => {
      client.removeQueries({ queryKey: ["receipt", id] });
      void client.invalidateQueries();
      // shortcut: il toast vive su questa schermata, quindi si esce dopo averlo mostrato.
      toast("Scontrino eliminato.");
      setShowDelete(false);
      setTimeout(() => router.back(), 900);
    },
  });

  if (detail.isPending) return <Screen top><Loading /></Screen>;
  if (!detail.data) {
    return <Screen top><ErrorCard error={detail.error} retry={detail.refetch} /></Screen>;
  }
  const { receipt, extraction: e, items, fileUrl, usage } = detail.data;
  const currency = e?.currency ?? "EUR";
  const working = receipt.status === "uploaded" || receipt.status === "processing";
  const canReextract =
    receipt.source !== "manual" && (receipt.status === "extracted" || receipt.status === "failed");

  const methodRows: [string, string][] = e
    ? [["Metodo", e.method === "llm" ? "Lettura automatica" : "Inserimento manuale"]]
    : [];
  if (e?.method === "llm") {
    methodRows.push(
      ["Confidenza", e.confidence === null ? "n/d" : `${Math.round(e.confidence * 100)}%`],
      ["Provider", (usage?.provider ?? e.provider) ? capitalize(usage?.provider ?? e.provider ?? "") : "n/d"],
      ["Modello", usage?.model || e.model || "n/d"],
      ["Token usati", usage?.totalTokens == null ? "n/d" : usage.totalTokens.toLocaleString("it-IT")],
    );
    if (e.keySource) methodRows.push(["Chiave", e.keySource === "platform" ? "Pitock AI" : "La tua chiave"]);
  }
  if (e?.editedByUser) methodRows.push(["Correzione", "Modificata da te"]);

  return (
    <>
    <Screen top onRefresh={() => detail.refetch()}>
      <Pressable
        accessibilityRole="button" onPress={() => router.back()}
        style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44 }}
      >
        <Icon name="arrow-left" size={18} color={t.text} />
        <Txt>Indietro</Txt>
      </Pressable>
      <View style={{ gap: 4 }}>
        <Txt bold size={24}>{e?.merchantName ?? receipt.originalFilename ?? "Scontrino"}</Txt>
        <Txt tone="muted" size={14}>{formatDate(e?.purchasedAt ?? receipt.createdAt)}</Txt>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {canReextract ? (
          <Button kind="secondary" title="Rilancia estrazione" onPress={() => setShowReextract(true)} />
        ) : null}
        <Button kind="danger" title="Elimina" onPress={() => setShowDelete(true)} />
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Badge label={SOURCE_LABEL[receipt.source]} />
        <Badge label={STATUS_LABEL[receipt.status]} kind={receipt.status === "failed" ? "danger" : "brand"} />
      </View>
      {working ? (
        <Notice icon="alert" spin title="Estrazione in corso">
          <Txt tone="muted" size={14}>Stiamo leggendo lo scontrino: i dati compaiono qui tra poco.</Txt>
        </Notice>
      ) : null}
      {receipt.status === "pending_upload" ? (
        <Notice icon="upload" title="Caricamento non completato">
          <Txt tone="muted" size={14}>Il file non è stato caricato del tutto. Eliminalo e caricalo di nuovo da Aggiungi.</Txt>
        </Notice>
      ) : null}
      {receipt.status === "failed" ? (
        <Notice icon="alert" error title="Estrazione non riuscita">
          <Txt size={14}>{extractionErrorMessage(receipt.errorCode)}</Txt>
          {AI_SETTINGS_CODES.has(receipt.errorCode ?? "") ? (
            <Button
              kind="secondary" onPress={() => router.push("/settings-ai")}
              title={OWN_KEY_CODES.has(receipt.errorCode ?? "") ? "Aggiungi la tua chiave" : "Vai alle impostazioni"}
            />
          ) : null}
        </Notice>
      ) : null}
      <Dialog
        open={showReextract && canReextract} onClose={() => setShowReextract(false)}
        title="Rilancia estrazione"
        description="Lo scontrino viene letto di nuovo. L'estrazione attuale resta nello storico."
      >
        <SelectField
          label="Provider" allLabel="Come nelle impostazioni" value={provider}
          options={PROVIDERS.map((p) => ({ value: p, label: capitalize(p) }))}
          onChange={(v) => setProvider((v || null) as Schemas["Provider"] | null)}
        />
        <Field
          label="Modello (facoltativo)" value={model} onChangeText={setModel} maxLength={200}
          autoCapitalize="none" autoCorrect={false}
        />
        {suggestions.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {suggestions.slice(0, 8).map((m) => (
              <Pressable
                key={m.id} accessibilityRole="button" onPress={() => setModel(m.id)}
                style={{ borderWidth: 1, borderColor: t.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: model === m.id ? t.soft : "transparent" }}
              >
                <Txt size={13}>{m.label}</Txt>
              </Pressable>
            ))}
          </View>
        ) : null}
        <Txt size={12} tone="muted">
          Vale solo con la tua chiave API: ad esempio gpt-5-mini. Con Pitock AI si usa il modello predefinito.
        </Txt>
        <ErrorText error={reextract.error} />
        <DialogActions
          confirm="Rilancia" busy={reextract.isPending}
          disabled={provider === null && model.trim() !== ""}
          onCancel={() => setShowReextract(false)} onConfirm={() => reextract.mutate()}
        />
      </Dialog>
      <Dialog
        open={showDelete} onClose={() => setShowDelete(false)} title="Eliminare lo scontrino?"
        description="Il file, le estrazioni e le righe vengono cancellati. L'operazione non si può annullare."
      >
        <ErrorText error={remove.error} />
        <DialogActions
          kind="danger" confirm="Elimina" busy={remove.isPending}
          onCancel={() => setShowDelete(false)} onConfirm={() => remove.mutate()}
        />
      </Dialog>
      <Txt bold size={18}>File originale</Txt>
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
        <View
          style={{ alignItems: "center", gap: 12, padding: 20, borderWidth: 1, borderStyle: "dashed", borderColor: t.border, borderRadius: 12 }}
        >
          <Txt tone="muted" size={14} style={{ textAlign: "center" }}>
            {receipt.mimeType === "application/pdf" ? "Apri il PDF per vederlo a schermo intero." : "Apri l'immagine a schermo intero."}
          </Txt>
          <Pressable
            accessibilityRole="link" onPress={() => void Linking.openURL(fileUrl)}
            style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingHorizontal: 16, borderWidth: 1, borderColor: t.border, borderRadius: 8 }}
          >
            <Icon name="external" size={16} color={t.text} />
            <Txt size={15}>Apri il file in una nuova scheda</Txt>
          </Pressable>
        </View>
      ) : (
        <Txt tone="muted">Nessun file allegato.</Txt>
      )}
      {e ? (
        <>
          <Txt bold size={18}>Dati dello scontrino</Txt>
          {e.confidence !== null && e.confidence < LOW_CONFIDENCE ? (
            <View style={{ flexDirection: "row", gap: 8, padding: 12, borderRadius: 8, borderWidth: 1, borderColor: "#d9770666", backgroundColor: "#fffbeb" }}>
              <Icon name="warning" size={16} color="#78350f" />
              <Txt size={14} style={{ flex: 1, color: "#78350f" }}>Confidenza bassa: controlla con attenzione i dati estratti.</Txt>
            </View>
          ) : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 8 }}>
            {methodRows.map(([label, value]) => (
              <View key={label} style={{ width: "50%", paddingRight: 8 }}>
                <Txt tone="muted" size={12}>{label}</Txt>
                <Txt bold size={14}>{value}</Txt>
              </View>
            ))}
          </View>
          <ReceiptFormView
            key={e.id}
            editing
            initial={formFromExtraction(e)}
            onSave={async (form) => {
              await unwrap(
                api.PATCH("/v1/extractions/{id}", {
                  params: { path: { id: e.id } },
                  body: toPatch(form, e),
                }),
              );
              void client.invalidateQueries();
            }}
          />
        </>
      ) : null}
      <Txt bold size={18}>Storico estrazioni</Txt>
      {!showHistory ? (
        <Button kind="secondary" title="Mostra lo storico" onPress={() => setShowHistory(true)} />
      ) : history.isPending ? (
        <Loading />
      ) : history.isError ? (
        <ErrorCard error={history.error} retry={history.refetch} />
      ) : history.data.items.length === 0 ? (
        <Txt tone="muted">Nessuna lettura.</Txt>
      ) : (
        <Card>
          {history.data.items.map((x) => (
            <Line
              key={x.id}
              title={`Estrazione del ${formatDate(x.createdAt)}${x.isCurrent ? " · Corrente" : ""}`}
              detail={`${x.model ?? "Inserimento manuale"}${x.editedByUser ? " · corretto" : ""}`}
              value={money(x.total, x.currency)}
            />
          ))}
        </Card>
      )}
    </Screen>
    <ToastHost />
    </>
  );
}
