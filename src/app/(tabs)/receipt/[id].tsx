import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Linking, ScrollView, View, useWindowDimensions } from "react-native";
import {
  Badge, Button, EmptyState, ErrorState, ErrorText, Field, PageHeader, Callout, Screen, Select, Skeleton, Spinner, Txt,
} from "@/ui/components";
import { ReceiptStatusBadge, SourceBadge } from "@/ui/badges";
import { Dialog, DialogActions, DialogFooter } from "@/ui/dialog";
import { Icon, type IconName } from "@/ui/icons";
import { PROVIDER_LABEL } from "@/ui/labels";
import { BackLink, ReceiptFormView } from "@/ui/receipt-form";
import { useTheme } from "@/ui/theme";
import { toast } from "@/ui/toast";
import { alpha, tokens } from "@/ui/tokens";
import { api, type Schemas } from "@/lib/api";
import { ApiError, extractionErrorMessage } from "@/lib/errors";
import { unwrap } from "@/lib/client";
import { safeFileUrl } from "@/ui/file-url";
import { formFromExtraction, type ReceiptForm } from "@/lib/receipt-form";
import { isLowConfidence } from "@/lib/shared/extraction";
import { formatAmountInput, formatCurrency, formatDateTime, formatNumber } from "@/lib/shared/format";

const AI_SETTINGS_CODES = new Set([
  "USER_KEY_MISSING", "USER_KEY_INVALID", "USER_KEY_QUOTA", "PLATFORM_QUOTA_EXCEEDED", "AI_NOT_CONFIGURED",
]);
const OWN_KEY_CODES = new Set(["PLATFORM_QUOTA_EXCEEDED", "AI_NOT_CONFIGURED"]);
const ZOOM_LEVELS = [1, 1.5, 2, 3] as const;
const METHOD_LABEL = { llm: "Lettura automatica", manual: "Inserimento manuale" } as const;
const NA = "n/d";

const merchantLabel = (name: string | null | undefined) => name?.trim() || "Esercente non indicato";
const providerLabel = (p: string | null | undefined) =>
  !p ? NA : (PROVIDER_LABEL as Record<string, string>)[p] ?? p;
const isPending = (status: string) => status === "uploaded" || status === "processing";

const H2 = ({ children }: { children: string }) => (
  <Txt size="lg" weight="semibold" accessibilityRole="header">{children}</Txt>
);

function Notice({
  icon, title, error, spin, children,
}: { icon: IconName; title: string; error?: boolean; spin?: boolean; children?: React.ReactNode }) {
  const t = useTheme();
  return (
    <View
      accessibilityRole={spin ? "progressbar" : undefined}
      style={{
        flexDirection: "row", gap: 12, padding: 16, borderRadius: tokens.radius.xl, borderWidth: 1,
        borderColor: error ? alpha(t.destructive, 0.3) : t.border,
        backgroundColor: error ? alpha(t.destructive, 0.05) : alpha(t.soft, 0.4),
      }}
    >
      <View style={{ marginTop: 2 }}>
        {spin ? <Spinner size={20} color={t.mutedForeground} /> : <Icon name={icon} size={20} color={error ? t.destructive : t.mutedForeground} />}
      </View>
      <View style={{ flex: 1, gap: 8 }}>
        <Txt size="sm" weight="semibold">{title}</Txt>
        {children}
      </View>
    </View>
  );
}

function StatusNotice({ status, errorCode }: { status: string; errorCode: string | null }) {
  const router = useRouter();
  if (isPending(status)) {
    return (
      <Notice icon="loader-circle" spin title="Estrazione in corso">
        <Txt size="sm" tone="muted">Stiamo leggendo lo scontrino: i dati compaiono qui tra poco.</Txt>
      </Notice>
    );
  }
  if (status === "pending_upload") {
    return (
      <Notice icon="cloud-upload" title="Caricamento non completato">
        <Txt size="sm" tone="muted">Il file non è stato caricato del tutto. Eliminalo e caricalo di nuovo da Aggiungi.</Txt>
      </Notice>
    );
  }
  if (status === "failed") {
    return (
      <Notice error icon="circle-alert" title="Estrazione non riuscita">
        <Txt size="sm">{extractionErrorMessage(errorCode)}</Txt>
        {AI_SETTINGS_CODES.has(errorCode ?? "") ? (
          <Button
            variant="outline" icon="settings" style={{ height: 44, alignSelf: "flex-start" }}
            onPress={() => router.push("/settings-ai")}
          >
            {OWN_KEY_CODES.has(errorCode ?? "") ? "Inserisci una chiave" : "Vai alle impostazioni"}
          </Button>
        ) : null}
      </Notice>
    );
  }
  return null;
}

function Placeholder({ icon, title, description }: { icon: IconName; title: string; description: string }) {
  const t = useTheme();
  return (
    <View
      style={{
        minHeight: 192, alignItems: "center", justifyContent: "center", gap: 8, padding: 24, borderWidth: 1,
        borderStyle: "dashed", borderColor: t.border, borderRadius: tokens.radius.xl, backgroundColor: alpha(t.soft, 0.4),
      }}
    >
      <Icon name={icon} size={32} color={t.mutedForeground} />
      <Txt weight="semibold" style={{ textAlign: "center" }}>{title}</Txt>
      <Txt size="sm" tone="muted" style={{ textAlign: "center", maxWidth: 320 }}>{description}</Txt>
    </View>
  );
}

const OpenFile = ({ url }: { url: string }) => (
  <Button variant="outline" icon="external-link" style={{ height: 44 }} onPress={() => void Linking.openURL(url)}>
    Apri il file in una nuova scheda
  </Button>
);

function ImageViewer({ url }: { url: string }) {
  const t = useTheme();
  const { height } = useWindowDimensions();
  const [zoomIndex, setZoomIndex] = useState(0);
  const [failed, setFailed] = useState(false);
  const [ratio, setRatio] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const zoom = ZOOM_LEVELS[zoomIndex]!;
  if (failed) {
    return (
      <Placeholder
        icon="file-x" title="Non è stato possibile mostrare l'immagine."
        description="Il file non è stato caricato del tutto o non è più disponibile."
      />
    );
  }
  const zoomButton = (icon: IconName, label: string, disabled: boolean, next: number) => (
    <Button
      variant="outline" size="icon" icon={icon} accessibilityLabel={label} disabled={disabled}
      style={{ width: 44, height: 44 }} onPress={() => setZoomIndex(next)}
    />
  );
  const imageWidth = width * zoom;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        {zoomButton("zoom-out", "Riduci", zoomIndex === 0, Math.max(0, zoomIndex - 1))}
        {zoomButton("zoom-in", "Ingrandisci", zoomIndex === ZOOM_LEVELS.length - 1, Math.min(ZOOM_LEVELS.length - 1, zoomIndex + 1))}
        {zoomButton("maximize", "Adatta alla finestra", zoomIndex === 0, 0)}
        <Txt size="sm" tone="muted" style={{ fontVariant: ["tabular-nums"] }}>Zoom {Math.round(zoom * 100)}%</Txt>
        <View style={{ marginLeft: "auto" }}><OpenFile url={url} /></View>
      </View>
      <View
        accessibilityLabel="Immagine dello scontrino"
        onLayout={(e) => setWidth(e.nativeEvent.layout.width - 2)}
        style={{
          maxHeight: height * 0.7, overflow: "hidden", borderWidth: 1, borderColor: t.border,
          borderRadius: tokens.radius.xl, backgroundColor: alpha(t.soft, 0.4),
        }}
      >
        {ratio === null ? <Skeleton height={Math.max(width, 1) * (4 / 3)} radius={0} /> : null}
        <ScrollView nestedScrollEnabled overScrollMode="never">
          <ScrollView horizontal nestedScrollEnabled overScrollMode="never">
            <Image
              source={{ uri: url }} contentFit="fill" accessibilityLabel="Immagine dello scontrino"
              onLoad={(e) => setRatio(e.source.width / e.source.height)}
              onError={() => setFailed(true)}
              style={ratio === null ? { width: 1, height: 1, position: "absolute", opacity: 0 } : { width: imageWidth, aspectRatio: ratio }}
            />
          </ScrollView>
        </ScrollView>
      </View>
    </View>
  );
}

/** File originale: immagine con zoom, PDF da aprire fuori dall'app o riquadro per gli inserimenti manuali. */
function Viewer({ receipt, fileUrl }: { receipt: Schemas["Receipt"]; fileUrl?: string }) {
  const t = useTheme();
  if (receipt.source === "manual") {
    return <Placeholder icon="pen-line" title="Inserito a mano" description="Questo scontrino non ha un file: i dati sono stati inseriti con il form." />;
  }
  const url = safeFileUrl(fileUrl);
  if (!url) {
    return <Placeholder icon="file-x" title="File non disponibile" description="Il file non è stato caricato del tutto o non è più disponibile." />;
  }
  if (receipt.mimeType === "application/pdf") {
    return (
      <View
        style={{
          alignItems: "center", gap: 12, padding: 24, borderWidth: 1, borderStyle: "dashed", borderColor: t.border,
          borderRadius: tokens.radius.xl, backgroundColor: alpha(t.soft, 0.4),
        }}
      >
        <Icon name="file-text" size={32} color={t.mutedForeground} />
        <Txt size="sm" style={{ textAlign: "center" }}>Apri il PDF per vederlo a schermo intero.</Txt>
        <OpenFile url={url} />
      </View>
    );
  }
  return <ImageViewer key={url} url={url} />;
}

function Meta({ e, usage }: { e: Schemas["ExtractionDetail"]; usage: Schemas["ReceiptDetail"]["usage"] }) {
  const rows: [string, string][] = [["Metodo", METHOD_LABEL[e.method]]];
  if (e.method === "llm") {
    rows.push(
      ["Confidenza", e.confidence === null ? NA : `${formatNumber(Math.round(e.confidence * 100), 0)}%`],
      ["Provider", providerLabel(usage?.provider ?? e.provider)],
      ["Modello", usage?.model || e.model || NA],
      ["Token usati", usage?.totalTokens == null ? NA : formatNumber(usage.totalTokens, 0)],
    );
    if (e.keySource) rows.push(["Chiave", e.keySource === "platform" ? "Pitock AI" : "La tua chiave"]);
  }
  if (e.editedByUser) rows.push(["Correzione", "Modificata da te"]);
  return (
    <View style={{ gap: 12 }}>
      {isLowConfidence(e.confidence) ? <Callout>Confidenza bassa: controlla con attenzione i dati estratti.</Callout> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 8, marginHorizontal: -8 }}>
        {rows.map(([label, value]) => (
          <View key={label} style={{ width: "50%", paddingHorizontal: 8 }}>
            <Txt size="xs" tone="muted">{label}</Txt>
            <Txt size="sm" weight="medium">{value}</Txt>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Valori iniziali come extractionToFormValues della web: importi con due decimali. */
function editValues(e: Schemas["ExtractionDetail"]): ReceiptForm {
  const base = formFromExtraction(e);
  const amount = (v: number | null) => (v === null ? "" : formatAmountInput(v));
  return {
    ...base,
    total: amount(e.total),
    taxTotal: amount(e.taxTotal),
    items: base.items.map((item, i) => ({ ...item, amount: amount(e.items[i]!.amount) })),
  };
}

/** Corpo di PATCH /v1/extractions/{id} come toExtractionPatch della web. */
function toPatch(
  form: ReceiptForm, input: Schemas["ManualReceiptInput"], e: Schemas["ExtractionDetail"],
): Schemas["ExtractionPatch"] {
  return {
    merchantName: input.merchantName,
    purchasedAt: input.purchasedAt,
    total: input.total,
    currency: input.currency,
    category: input.category,
    paymentMethod: input.paymentMethod,
    avoidability: input.avoidability ?? null,
    merchantVat: input.merchantVat ?? null,
    taxTotal: input.taxTotal ?? null,
    notes: input.notes ?? null,
    items: (input.items ?? []).map((item, i) => {
      const f = form.items[i]!;
      // Il prodotto normalizzato vale solo se la descrizione non è cambiata.
      const original = e.items.find(
        (o) =>
          o.description.trim() === item.description.trim() && o.normalizedName === f.normalizedName &&
          (o.brand ?? "") === f.brand && (o.size === null ? "" : String(o.size).replace(".", ",")) === f.size,
      );
      return original
        ? { ...item, normalizedName: original.normalizedName, brand: original.brand, size: original.size, sizeUnit: original.sizeUnit }
        : item;
    }),
  } as Schemas["ExtractionPatch"];
}

function History({ id }: { id: string }) {
  const t = useTheme();
  const history = useQuery({
    queryKey: ["history", id],
    queryFn: () => unwrap(api.GET("/v1/receipts/{id}/extractions", { params: { path: { id } } })),
  });
  let content;
  if (history.isPending) {
    content = (
      <View accessibilityRole="progressbar" style={{ gap: 8 }}>
        <Skeleton height={56} />
        <Skeleton height={56} />
      </View>
    );
  } else if (history.isError) {
    content = <ErrorState description="Non è stato possibile caricare lo storico." onRetry={() => void history.refetch()} />;
  } else if (history.data.items.length === 0) {
    content = <Txt size="sm" tone="muted">Nessuna estrazione per questo scontrino.</Txt>;
  } else {
    content = (
      <View style={{ gap: 8 }}>
        {history.data.items.map((x) => (
          <View
            key={x.id}
            style={{
              gap: 4, padding: 12, borderWidth: 1, borderColor: t.border, borderRadius: tokens.radius.lg,
              backgroundColor: t.card,
            }}
          >
            <View style={{ gap: 2 }}>
              <Txt size="sm" weight="medium">Estrazione del {formatDateTime(x.createdAt)}</Txt>
              <Txt size="sm" tone="muted">
                {[METHOD_LABEL[x.method], x.provider && providerLabel(x.provider), x.model].filter(Boolean).join(" · ")}
              </Txt>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
              <Txt size="sm">{merchantLabel(x.merchantName)}</Txt>
              {x.total !== null ? (
                <Txt size="sm" weight="semibold" style={{ fontVariant: ["tabular-nums"] }}>{formatCurrency(x.total, x.currency)}</Txt>
              ) : null}
              {x.isCurrent ? <Badge variant="brand" label="Corrente" /> : null}
              {x.editedByUser ? <Badge variant="outline" label="Modificata" /> : null}
            </View>
          </View>
        ))}
      </View>
    );
  }
  return (
    <View style={{ gap: 12 }}>
      <H2>Storico estrazioni</H2>
      {content}
    </View>
  );
}

export default function ReceiptDetail() {
  const { id, edit } = useLocalSearchParams<{ id: string; edit?: string }>();
  const router = useRouter();
  const client = useQueryClient();
  const path = { params: { path: { id } } };
  const [showReextract, setShowReextract] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [provider, setProvider] = useState<Schemas["Provider"] | "">("");
  const [model, setModel] = useState("");

  const detail = useQuery({
    queryKey: ["receipt", id],
    queryFn: () => unwrap(api.GET("/v1/receipts/{id}", path)),
    // L'URL firmato del file dura 10 minuti.
    refetchInterval: (query) => {
      const status = query.state.data?.receipt.status;
      return status && isPending(status) ? 3000 : 8 * 60_000;
    },
  });
  // A elaborazione finita lo storico ha una nuova estrazione.
  const status = detail.data?.receipt.status;
  const previous = useRef(status);
  useEffect(() => {
    if (previous.current && status && isPending(previous.current) && !isPending(status)) {
      void client.invalidateQueries({ queryKey: ["history", id] });
      void client.invalidateQueries({ queryKey: ["receipts"] });
    }
    previous.current = status;
  }, [client, id, status]);

  const reextract = useMutation({
    mutationFn: () =>
      unwrap(api.POST("/v1/receipts/{id}/reextract", {
        ...path, body: { ...(provider ? { provider } : {}), ...(model.trim() ? { model: model.trim() } : {}) },
      })),
    onSuccess: () => {
      setShowReextract(false);
      toast.success("Estrazione rilanciata: i nuovi dati arrivano tra poco.");
      void client.invalidateQueries();
    },
  });
  const remove = useMutation({
    mutationFn: () => unwrap(api.DELETE("/v1/receipts/{id}", path)),
    onSuccess: () => {
      client.removeQueries({ queryKey: ["receipt", id] });
      void client.invalidateQueries();
      setShowDelete(false);
      toast.success("Scontrino eliminato.");
      router.replace("/receipts");
    },
  });

  if (detail.isPending) {
    return (
      <Screen gap={0}>
        <BackLink />
        <View accessibilityRole="progressbar" accessibilityLabel="Caricamento dello scontrino…" style={{ gap: 16 }}>
          <Skeleton width={240} height={32} />
          <View style={{ gap: 24 }}>
            <Skeleton height={384} radius={tokens.radius.xl} />
            <Skeleton height={384} radius={tokens.radius.xl} />
          </View>
        </View>
      </Screen>
    );
  }
  if (detail.isError) {
    const missing = detail.error instanceof ApiError && (detail.error.status === 404 || detail.error.status === 400);
    return (
      <Screen gap={0}>
        <BackLink />
        {missing ? (
          <EmptyState title="Scontrino non trovato" description="Lo scontrino non esiste o è stato eliminato." />
        ) : (
          <ErrorState description="Non è stato possibile caricare lo scontrino." onRetry={() => void detail.refetch()} />
        )}
      </Screen>
    );
  }

  const { receipt, extraction: e, fileUrl, usage } = detail.data;
  const isManual = receipt.source === "manual";
  const pending = isPending(receipt.status);
  const canReextract = !isManual && (receipt.status === "extracted" || receipt.status === "failed");
  const modelError = model.trim().length > 200 ? "Massimo 200 caratteri." : undefined;

  const openReextract = () => {
    setProvider("");
    setModel("");
    reextract.reset();
    setShowReextract(true);
  };
  const openDelete = () => {
    remove.reset();
    setShowDelete(true);
  };

  return (
    <Screen gap={0} onRefresh={() => detail.refetch()}>
      <BackLink />
      <View style={{ marginBottom: 8 }}>
        <PageHeader
          title={merchantLabel(e?.merchantName)}
          description={formatDateTime(e?.purchasedAt ?? receipt.createdAt)}
          actions={
            <View accessibilityRole="toolbar" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {!isManual ? (
                <Button variant="outline" icon="refresh-cw" style={{ height: 44 }} disabled={!canReextract} onPress={openReextract}>
                  Rilancia estrazione
                </Button>
              ) : null}
              <Button variant="destructive" icon="trash" style={{ height: 44 }} onPress={openDelete}>Elimina</Button>
            </View>
          }
        />
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 24 }}>
        <SourceBadge source={receipt.source} />
        <ReceiptStatusBadge status={receipt.status} />
        {!isManual && !canReextract ? (
          <Txt size="xs" tone="muted">Si può rilanciare a elaborazione finita.</Txt>
        ) : null}
      </View>

      <View style={{ gap: 24 }}>
        <View style={{ gap: 12 }}>
          <H2>File originale</H2>
          <Viewer receipt={receipt} fileUrl={fileUrl} />
        </View>
        <View style={{ gap: 16 }}>
          <H2>Dati dello scontrino</H2>
          <StatusNotice status={receipt.status} errorCode={receipt.errorCode ?? null} />
          {e && !pending ? (
            <>
              <Meta e={e} usage={usage} />
              <ReceiptFormView
                key={e.id}
                mode="edit"
                autoFocus={edit === "1"}
                initial={editValues(e)}
                onSave={async (form, input) => {
                  const updated = await unwrap(
                    api.PATCH("/v1/extractions/{id}", { params: { path: { id: e.id } }, body: toPatch(form, input, e) }),
                  );
                  void client.invalidateQueries();
                  return editValues(updated);
                }}
              />
            </>
          ) : null}
          {!e && !pending && receipt.status !== "failed" ? (
            <Txt size="sm" tone="muted">Non ci sono ancora dati estratti per questo scontrino.</Txt>
          ) : null}
        </View>
      </View>

      <View style={{ marginTop: 32 }}><History id={id} /></View>

      <Dialog
        variant="dialog" open={showReextract && canReextract} onClose={() => setShowReextract(false)}
        title="Rilancia estrazione"
        description="Lo scontrino viene letto di nuovo. L'estrazione attuale resta nello storico."
      >
        <Field label="Provider">
          {(c) => (
            <Select
              {...c} value={provider}
              options={[{ value: "", label: "Come nelle impostazioni" }, ...Object.entries(PROVIDER_LABEL).map(([value, label]) => ({ value, label }))]}
              onChange={(v) => setProvider(v as Schemas["Provider"] | "")}
            />
          )}
        </Field>
        <Field
          label="Modello" labelSuffix="facoltativo" value={model} error={modelError} autoComplete="off"
          autoCapitalize="none" autoCorrect={false} onChangeText={setModel}
          hint="Facoltativo, vale solo con la tua chiave API: ad esempio gpt-5-mini. Con Pitock AI si usa il modello predefinito."
        />
        <ErrorText error={reextract.error} />
        <DialogFooter>
          <Button variant="outline" style={{ height: 44 }} onPress={() => setShowReextract(false)}>Annulla</Button>
          <Button brand style={{ height: 44 }} disabled={reextract.isPending} onPress={() => !modelError && reextract.mutate()}>
            {reextract.isPending ? "Invio…" : "Rilancia"}
          </Button>
        </DialogFooter>
      </Dialog>
      <Dialog
        open={showDelete} onClose={() => setShowDelete(false)} title="Eliminare lo scontrino?"
        description="Il file, le estrazioni e le righe vengono cancellati. L'operazione non si può annullare."
      >
        <ErrorText error={remove.error} />
        <DialogActions
          kind="danger" confirm={remove.isPending ? "Eliminazione…" : "Elimina"} disabled={remove.isPending}
          onCancel={() => setShowDelete(false)} onConfirm={() => remove.mutate()}
        />
      </Dialog>
    </Screen>
  );
}
