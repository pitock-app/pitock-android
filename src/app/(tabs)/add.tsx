import { useQueryClient } from "@tanstack/react-query";
import * as DocumentPicker from "expo-document-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Image, Linking, Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import {
  Badge, Button, Card, ErrorText, PageHeader, Progress, Screen, Tabs, Txt,
} from "@/ui/components";
import { Icon, type IconName } from "@/ui/icons";
import { CATEGORY_LABEL } from "@/ui/labels";
import { TRANSITION } from "@/ui/motion";
import { ReceiptFormView } from "@/ui/receipt-form";
import { useTheme, type Theme } from "@/ui/theme";
import { alpha, tokens } from "@/ui/tokens";
import { toast } from "@/ui/toast";
import { api } from "@/lib/api";
import { unwrap } from "@/lib/client";
import { queueErrorMessage } from "@/lib/errors";
import { LEGAL_URL } from "@/lib/legal";
import { manualFormDefaults } from "@/lib/receipt-form";
import { clearShared, useShared } from "@/lib/share-intent";
import { formatCurrency, formatDate, formatFileSize } from "@/lib/shared/format";
import {
  hasActiveUploads, queueOutcome, reviewIssues, sortQueue, uploadQueue, useUploadQueue,
  type QueueItem, type QueueOutcome, type ReviewIssue,
} from "@/lib/upload-queue";

const { radius } = tokens;
const MODES = ["camera", "file", "manual"] as const;
type Mode = (typeof MODES)[number];
const MODE_LABEL = { camera: "Foto", file: "File", manual: "Manuale" } as const;
const MODE_ICON = { camera: "camera", file: "file-up", manual: "pencil-line" } as const;

// Testi di it.capture (pitock-web).
const STATUS = {
  queued: "In coda", preparing: "Preparazione", hashing: "Controllo", requesting: "Preparazione caricamento",
  uploading: "Caricamento", completing: "Conferma", processing: "In elaborazione", done: "Pronto",
  failed: "Errore", duplicate: "Duplicato",
} as const;
const ISSUE: Record<ReviewIssue, string> = {
  lowConfidence: "lettura poco affidabile", itemsTotal: "le righe non tornano con il totale",
  merchantName: "esercente non letto", total: "totale non letto", purchasedAt: "data non letta",
};
const SOURCE = { camera: "Foto", file: "File" } as const;
const AI_SETTINGS_CODES = ["USER_KEY_MISSING", "USER_KEY_INVALID", "USER_KEY_QUOTA", "PLATFORM_QUOTA_EXCEEDED", "AI_NOT_CONFIGURED"];

const MAX_FILES = 20;
const MB = 1024 * 1024;
const EXT_MIME: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif", pdf: "application/pdf",
};
/** Il tipo dichiarato, se c'è; altrimenti quello dedotto dall'estensione. */
const mimeOf = (name?: string | null, mime?: string | null) => mime || EXT_MIME[/\.(\w+)$/.exec(name ?? "")?.[1]?.toLowerCase() ?? ""];
const isPdf = (name?: string | null, mime?: string | null) => mimeOf(name, mime) === "application/pdf";
const isAccepted = (name?: string | null, mime?: string | null) => /^image\/(jpeg|png|webp|heic|heif)$|^application\/pdf$/.test(mimeOf(name, mime) ?? "");
const pad = (n: number) => String(n).padStart(2, "0");
/** Nome dei file senza nome proprio, come photoFileName della web. */
const photoFileName = (d = new Date()) =>
  `foto-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.jpg`;

/** Come validateFiles della web: ammessi e scartati con il motivo. */
function validate(assets: { name: string; mimeType?: string | null; size?: number | null; uri: string }[]) {
  const accepted: typeof assets = [];
  const rejected: { name: string; reason: string }[] = [];
  for (const a of assets) {
    const max = isPdf(a.name, a.mimeType) ? 10 : 25;
    const reason = !isAccepted(a.name, a.mimeType) ? "tipo di file non ammesso"
      : a.size === 0 ? "file vuoto"
      : (a.size ?? 0) > max * MB ? `file troppo grande (massimo ${max} MB)`
      : accepted.length >= MAX_FILES ? "massimo 20 file per volta" : null;
    if (reason) rejected.push({ name: a.name, reason });
    else accepted.push(a);
  }
  return { accepted, rejected };
}

/** Cerchio bg-muted 48 con icona 24 (FileDropzone). */
const Circle = ({ icon }: { icon: IconName }) => {
  const t = useTheme();
  return (
    <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: t.muted, alignItems: "center", justifyContent: "center" }}>
      <Icon name={icon} size={24} color={t.mutedForeground} />
    </View>
  );
};

/** Immagine locale a proporzioni naturali, alta al più `height` e larga al più `maxWidth`. */
function Photo({ uri, height, maxWidth, style }: { uri: string; height: number; maxWidth: number; style: object }) {
  const [ratio, setRatio] = useState(0.75);
  useEffect(() => {
    Image.getSize(uri, (w, h) => h && setRatio(w / h), () => undefined);
  }, [uri]);
  const h = Math.min(height, maxWidth / ratio);
  return <Image source={{ uri }} resizeMode="contain" style={[{ height: h, width: h * ratio }, style]} />;
}

const OutlineButton = ({ icon, label, onPress, disabled }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean }) => (
  <Button variant="outline" icon={icon} style={{ height: 44 }} onPress={onPress} disabled={disabled}>{label}</Button>
);

/** Pulsante h-11 con fondo ambra: `Button` non ha fondi personalizzati. Stessa struttura di `Button`. */
function SolidButton({ icon, label, bg, fg, onPress, px = 20 }: {
  icon: IconName; label: string; bg: string; fg: string; onPress: () => void; px?: number;
}) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      accessibilityRole="button" onPress={onPress} onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)}
      style={{ height: 44 }}
    >
      <Animated.View
        style={[{
          flex: 1, margin: 1, borderRadius: radius.lg - 1, backgroundColor: bg, paddingHorizontal: px, flexDirection: "row",
          gap: 6, alignItems: "center", justifyContent: "center", transform: [{ translateY: pressed ? 1 : 0 }],
        }, TRANSITION.all]}
      >
        <Icon name={icon} size={16} color={fg} />
        <Txt size="sm" weight="medium" numberOfLines={1} style={{ color: fg }}>{label}</Txt>
      </Animated.View>
    </Pressable>
  );
}

// ---------------------------------------------------------------- tab Foto

function CameraTab() {
  const t = useTheme();
  const { width, height } = useWindowDimensions();
  const [pieces, setPieces] = useState<string[]>([]);
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoName, setPhotoName] = useState<string | null>(null);
  const [rotating, setRotating] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [denied, setDenied] = useState(false);
  const show = (r: ImagePicker.ImagePickerResult) => {
    if (!r.canceled && r.assets[0]) {
      setPhoto(r.assets[0].uri);
      setPhotoName(r.assets[0].fileName ?? null);
    }
  };

  useEffect(() => {
    // Android può chiudere l'app mentre la fotocamera è aperta: qui si recupera lo scatto.
    void ImagePicker.getPendingResultAsync()
      .then((r) => r && "canceled" in r && show(r))
      .catch(() => undefined);
  }, []);

  const attempt = (action: () => Promise<void>) => {
    setError(null);
    action().catch(setError);
  };
  const shoot = () =>
    attempt(async () => {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      setDenied(!permission.granted);
      if (permission.granted) show(await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.9 }));
    });
  const pickFromDevice = () =>
    attempt(async () => {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"] });
      const a = r.canceled ? null : r.assets[0];
      if (!a) return;
      const name = a.fileName ?? photoFileName();
      const { rejected } = validate([{ name, mimeType: a.mimeType, size: a.fileSize, uri: a.uri }]);
      const reason = isPdf(name, a.mimeType) ? "tipo di file non ammesso" : rejected[0]?.reason;
      if (reason) toast.error(`${name}: ${reason}`);
      else show(r);
    });

  const rotate = async () => {
    if (!photo) return;
    setRotating(true);
    try {
      const image = await ImageManipulator.manipulate(photo).rotate(90).renderAsync();
      setPhoto((await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.92 })).uri);
      setPhotoName((n) => (n ? `${n.replace(/\.[^.]+$/, "")}.jpg` : n));
    } catch {
      toast.error("Non è stato possibile ruotare la foto.");
    } finally {
      setRotating(false);
    }
  };
  const addPiece = () => {
    if (!photo) return;
    setPieces((old) => [...old, photo]);
    setPhoto(null);
  };
  // I pezzi (più quello in anteprima) diventano un solo scontrino: l'unione in PDF la fa la coda.
  const confirm = () => {
    const uris = [...pieces, ...(photo ? [photo] : [])];
    if (!uris.length) return;
    uploadQueue.add([{ uris, name: uris.length === 1 && photoName ? photoName : photoFileName(), source: "camera" }]);
    toast.success("Foto aggiunta alla coda.");
    setPhoto(null);
    setPieces([]);
  };

  const count = pieces.length;
  const piecesLabel = count === 1 ? "1 pezzo dello scontrino" : `${count} pezzi dello scontrino`;
  const strip = count ? (
    <View
      accessibilityLabel={piecesLabel}
      style={{
        alignSelf: "stretch", maxWidth: 672, gap: 12, padding: 12, borderRadius: radius.xl, borderWidth: 1,
        borderColor: t.border, backgroundColor: alpha(t.muted, 0.5),
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Icon name="layers" size={16} color={t.foreground} />
        <Txt size="sm" weight="medium">{piecesLabel}</Txt>
      </View>
      <ScrollView horizontal overScrollMode="never" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {pieces.map((uri) => (
          <Photo
            key={uri} uri={uri} height={96} maxWidth={width}
            style={{ borderRadius: radius.md, borderWidth: 1, borderColor: t.border, backgroundColor: t.background }}
          />
        ))}
      </ScrollView>
      {photo ? null : (
        <>
          <Txt size="sm" tone="muted">Scatta il pezzo successivo, oppure unisci quelli che hai.</Txt>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Button brand icon="check" style={{ height: 44 }} onPress={confirm}>{count === 1 ? "Usa questa foto" : `Unisci ${count} pezzi e usa`}</Button>
            <OutlineButton icon="x" label="Annulla i pezzi" onPress={() => setPieces([])} />
          </View>
        </>
      )}
    </View>
  ) : null;

  if (photo) {
    return (
      <View style={{ alignItems: "center", gap: 16 }}>
        <Photo
          uri={photo} height={height * 0.6} maxWidth={width - 32}
          style={{ borderRadius: radius.xl, borderWidth: 1, borderColor: t.border, backgroundColor: t.muted }}
        />
        {strip}
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8, alignSelf: "stretch" }}>
          <OutlineButton icon="rotate-cw" label="Ruota 90°" onPress={() => void rotate()} disabled={rotating} />
          <OutlineButton icon="refresh-cw" label="Rifai" onPress={() => setPhoto(null)} />
          <OutlineButton icon="plus" label="Aggiungi un pezzo" onPress={addPiece} disabled={rotating} />
          <Button brand icon="check" style={{ height: 44 }} onPress={confirm} disabled={rotating}>
            {count > 0 ? `Unisci ${count + 1} pezzi e usa` : "Usa questa foto"}
          </Button>
        </View>
        <Txt size="xs" tone="muted" style={{ maxWidth: 448, textAlign: "center" }}>
          Scontrino lungo? Fotografalo a pezzi dall'alto in basso, lasciando un paio di righe in comune tra un pezzo e l'altro.
        </Txt>
      </View>
    );
  }
  return (
    <View style={{ alignItems: "center", gap: 16, paddingVertical: 24 }}>
      {strip}
      <Pressable
        accessibilityRole="button" onPress={shoot}
        style={({ pressed }) => ({
          width: "100%", maxWidth: 320, height: 64, borderRadius: radius["2xl"], backgroundColor: t.brand,
          flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center",
          transform: [{ translateY: pressed ? 1 : 0 }],
        })}
      >
        <Icon name="camera" size={24} color={t.brandForeground} />
        <Txt size="lg" weight="medium" style={{ color: t.brandForeground }}>Scatta foto</Txt>
      </Pressable>
      <Txt size="sm" tone="muted">Si apre la fotocamera del telefono.</Txt>
      <Txt size="sm" tone="muted">oppure carica una foto dal dispositivo</Txt>
      <OutlineButton icon="image-up" label="Carica una foto" onPress={pickFromDevice} />
      {denied ? (
        <>
          <Txt size="sm" tone="danger">Per scattare serve il permesso della fotocamera.</Txt>
          <Button variant="outline" style={{ height: 44 }} onPress={() => void Linking.openSettings()}>
            Apri le impostazioni di Android
          </Button>
        </>
      ) : null}
      <ErrorText error={error} />
    </View>
  );
}

// ---------------------------------------------------------------- tab File

function FileTab() {
  const t = useTheme();
  const [pressed, setPressed] = useState(false);
  const [rejected, setRejected] = useState<{ name: string; reason: string }[]>([]);
  const [error, setError] = useState<unknown>(null);
  const choose = () => {
    setError(null);
    DocumentPicker.getDocumentAsync({ type: ["image/*", "application/pdf"], multiple: true, copyToCacheDirectory: true })
      .then((result) => {
        if (result.canceled) return;
        const { accepted, rejected: refused } = validate(result.assets);
        setRejected(refused);
        if (!accepted.length) return;
        uploadQueue.add(accepted.map((a) => ({ uris: [a.uri], name: a.name, source: "file" as const })));
        toast.success(accepted.length === 1 ? "1 file aggiunto alla coda." : `${accepted.length} file aggiunti alla coda.`);
      })
      .catch(setError);
  };
  return (
    <View style={{ gap: 12 }}>
      <Pressable
        accessibilityRole="button" accessibilityLabel="Seleziona o trascina i file degli scontrini"
        onPress={choose} onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)}
      >
        <Animated.View
          style={[{
            alignItems: "center", justifyContent: "center", gap: 12, borderRadius: radius.xl, borderWidth: 2,
            borderStyle: "dashed", paddingHorizontal: 24, paddingVertical: 40,
            borderColor: pressed ? t.brand : t.input, backgroundColor: pressed ? alpha(t.brand, 0.05) : "transparent",
          }, TRANSITION.colors]}
        >
          <Circle icon="file-up" />
          <Txt weight="semibold" style={{ textAlign: "center" }}>Trascina qui gli scontrini</Txt>
          <Txt size="sm" tone="muted" style={{ textAlign: "center", maxWidth: 448 }}>
            Oppure fai clic per sceglierli. JPG, PNG, WebP, HEIC o PDF, fino a 20 file per volta.
          </Txt>
          <View style={{ height: 44, paddingHorizontal: 16, borderRadius: radius.lg, backgroundColor: t.primary, justifyContent: "center" }}>
            <Txt size="sm" weight="medium" style={{ color: t.primaryForeground }}>Scegli i file</Txt>
          </View>
        </Animated.View>
      </Pressable>
      {rejected.length ? (
        <View
          accessibilityRole="alert"
          style={{ borderWidth: 1, borderColor: alpha(t.destructive, 0.4), backgroundColor: alpha(t.destructive, 0.05), borderRadius: radius.lg, padding: 12 }}
        >
          <Txt size="sm" weight="medium" tone="danger">Alcuni file non sono stati aggiunti:</Txt>
          {rejected.map((f, i) => (
            <View key={`${f.name}-${i}`} style={{ marginTop: i ? 0 : 4, paddingLeft: 20 }}>
              <Txt size="sm" style={{ position: "absolute", left: 8 }}>•</Txt>
              <Txt size="sm"><Txt size="sm" weight="medium">{f.name}</Txt>: {f.reason}</Txt>
            </View>
          ))}
        </View>
      ) : null}
      <ErrorText error={error} />
    </View>
  );
}

// ---------------------------------------------------------------- tab Manuale

function ManualTab() {
  const t = useTheme();
  const router = useRouter();
  const client = useQueryClient();
  const [initial] = useState(() => manualFormDefaults());
  const [savedId, setSavedId] = useState<string | null>(null);
  return (
    <View style={{ gap: 24 }}>
      <ReceiptFormView
        mode="manual" initial={initial} submitLabel="Salva scontrino" savedMessage="Scontrino salvato."
        onSave={async (_form, input) => {
          setSavedId(null);
          const created = await unwrap(api.POST("/v1/receipts/manual", { body: input }));
          void client.invalidateQueries();
          setSavedId(created.receipt.id);
          return manualFormDefaults();
        }}
      />
      {savedId ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <Icon name="circle-check" size={16} color={t.brand} />
          <Txt size="sm">Scontrino salvato.</Txt>
          <Button
            variant="outline" style={{ height: 44 }}
            onPress={() => router.push({ pathname: "/receipt/[id]", params: { id: savedId } })}
          >
            Apri scontrino
          </Button>
        </View>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- coda

/** Badge pieni della coda (Pronto, Errore, Da controllare): `Badge` non ha questi fondi. */
function SolidBadge({ label, icon, bg, fg }: { label: string; icon: IconName; bg: string; fg: string }) {
  return (
    <View
      style={{
        flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", justifyContent: "center", height: 20, borderRadius: radius["4xl"],
        borderWidth: 1, borderColor: "transparent", overflow: "hidden", paddingHorizontal: 8, paddingVertical: 2, backgroundColor: bg,
      }}
    >
      <Icon name={icon} size={12} color={fg} />
      <Txt size="xs" weight="medium" numberOfLines={1} style={{ color: fg }}>{label}</Txt>
    </View>
  );
}

function StatusBadge({ item, outcome, t }: { item: QueueItem; outcome: QueueOutcome; t: Theme }) {
  const p = tokens.palette;
  const dark = t.scheme === "dark";
  if (outcome === "attention") return <SolidBadge icon="triangle-alert" label="Da controllare" bg={p.amber400} fg={p.amber950} />;
  switch (item.status) {
    case "done": return <SolidBadge icon="circle-check" label={STATUS.done} bg={dark ? p.emerald400 : p.emerald700} fg={dark ? p.emerald950 : "#ffffff"} />;
    case "failed": return <SolidBadge icon="flag" label={STATUS.failed} bg={dark ? p.red600 : t.destructive} fg="#ffffff" />;
    case "duplicate": return <Badge variant="outline" icon="copy" label={STATUS.duplicate} />;
    default: return <Badge variant="secondary" spin label={STATUS[item.status]} />;
  }
}

const isImage = (item: QueueItem) => !/\.(pdf|heic|heif)$/i.test(item.file.name ?? item.file.uris[0] ?? "");

function QueueCard({ item, removing, onRemove }: { item: QueueItem; removing: boolean; onRemove: (id: number) => void }) {
  const t = useTheme();
  const router = useRouter();
  const p = tokens.palette;
  const dark = t.scheme === "dark";
  const outcome = queueOutcome(item);
  const { status, result, receiptId } = item;
  const name = item.file.name ?? photoFileName();
  const attention = outcome === "attention";
  const tone = {
    failed: { borderColor: alpha(t.destructive, 0.5), borderLeftColor: t.destructive, borderLeftWidth: 4, backgroundColor: alpha(t.destructive, 0.05) },
    attention: { borderColor: alpha(p.amber500, 0.6), borderLeftColor: p.amber500, borderLeftWidth: 4, backgroundColor: dark ? alpha(p.amber950, 0.3) : p.amber50 },
    active: { backgroundColor: t.card },
    ok: { backgroundColor: t.card, borderLeftColor: dark ? p.emerald400 : p.emerald600, borderLeftWidth: 4 },
  }[outcome];
  const open = (id: string, edit?: boolean) =>
    router.push({ pathname: "/receipt/[id]", params: edit ? { id, edit: "1" } : { id } });
  const divider = { borderTopWidth: 1, borderTopColor: attention ? alpha(p.amber500, 0.4) : t.border, paddingTop: 12 };
  const amberFg = dark ? p.amber100 : p.amber900;
  const code = item.errorCode;
  return (
    <View
      accessibilityLabel={name}
      style={[{ gap: 12, borderRadius: radius.xl, borderWidth: 1, borderColor: t.border, padding: 12 }, status === "duplicate" ? { backgroundColor: t.card } : tone]}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
        <View
          style={{
            width: 56, height: 56, borderRadius: radius.lg, borderWidth: 1, borderColor: t.border, backgroundColor: t.muted,
            alignItems: "center", justifyContent: "center", overflow: "hidden",
          }}
        >
          {isImage(item) ? (
            <Image source={{ uri: item.file.uris[0] }} resizeMode="cover" style={{ width: "100%", height: "100%" }} />
          ) : (
            <Icon name="file-text" size={24} color={t.mutedForeground} />
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <Txt size="sm" weight="medium" numberOfLines={1} style={{ flexShrink: 1 }}>{name}</Txt>
            <StatusBadge item={item} outcome={outcome} t={t} />
          </View>
          <Txt size="xs" tone="muted">
            {SOURCE[item.file.source]}{item.sizeBytes !== undefined ? ` · ${formatFileSize(item.sizeBytes)}` : ""}
          </Txt>
          {status === "uploading" ? (
            <Progress value={(item.progress ?? 0) * 100} accessibilityLabel={`Avanzamento di ${name}`} style={{ marginTop: 4 }} />
          ) : null}
        </View>
        {status === "done" || status === "duplicate" ? (
          <Button
            variant="ghost" size="icon" icon="x" accessibilityLabel={`Rimuovi dalla coda: ${name}`}
            style={{ width: 44, height: 44 }} onPress={() => uploadQueue.dismiss(item.id)}
          />
        ) : null}
      </View>

      {status === "done" && result && receiptId ? (
        <View style={[divider, { gap: 12 }]}>
          {attention ? (
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
              <View style={{ marginTop: 2 }}><Icon name="triangle-alert" size={16} color={amberFg} /></View>
              <Txt size="sm" style={{ flex: 1, color: amberFg }}>
                La foto non è stata letta bene: controlla e correggi i dati.{" "}
                <Txt size="sm" weight="medium" style={{ color: amberFg }}>
                  ({reviewIssues(result).map((i) => ISSUE[i]).join(", ")})
                </Txt>
              </Txt>
            </View>
          ) : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 4 }}>
            <Txt size="sm" weight="medium" style={{ flexBasis: "45%", flexGrow: 1 }}>{result.merchantName ?? "Esercente non letto"}</Txt>
            {result.purchasedAt ? <Txt size="sm" style={{ flexBasis: "45%", flexGrow: 1 }}>{formatDate(result.purchasedAt)}</Txt> : null}
            {result.total !== null ? (
              <Txt size="sm" weight="semibold" style={{ flexBasis: "45%", flexGrow: 1, fontVariant: ["tabular-nums"] }}>
                {formatCurrency(result.total, result.currency)}
              </Txt>
            ) : null}
            {result.category ? <Txt size="sm" style={{ flexBasis: "45%", flexGrow: 1 }}>{CATEGORY_LABEL[result.category]}</Txt> : null}
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <OutlineButton icon="external-link" label="Apri" onPress={() => open(receiptId)} />
            {attention ? (
              <SolidButton icon="pencil" label="Correggi" bg={p.amber400} fg={p.amber950} px={10} onPress={() => open(receiptId, true)} />
            ) : (
              <OutlineButton icon="pencil" label="Correggi" onPress={() => open(receiptId, true)} />
            )}
          </View>
        </View>
      ) : null}

      {status === "duplicate" && item.duplicateOf ? (
        <View style={[divider, { gap: 8 }]}>
          <Txt size="sm">{queueErrorMessage("DUPLICATE")}</Txt>
          <View style={{ flexDirection: "row" }}>
            <OutlineButton icon="external-link" label="Vedi lo scontrino già caricato" onPress={() => open(item.duplicateOf!)} />
          </View>
        </View>
      ) : null}

      {status === "failed" ? (
        <View style={[divider, { gap: 8 }]}>
          <Txt size="sm" tone="danger">{queueErrorMessage(code)}</Txt>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {code && AI_SETTINGS_CODES.includes(code) ? (
              <OutlineButton
                icon="settings" onPress={() => router.push("/settings-ai")}
                label={code === "PLATFORM_QUOTA_EXCEEDED" || code === "AI_NOT_CONFIGURED" ? "Inserisci una chiave" : "Vai alle impostazioni"}
              />
            ) : null}
            {item.failedStep === "timeout" && receiptId ? <OutlineButton icon="external-link" label="Apri" onPress={() => open(receiptId)} /> : null}
            <OutlineButton icon="rotate-ccw" label="Riprova" onPress={() => uploadQueue.retry(item.id)} />
            <Button variant="destructive" icon="trash" style={{ height: 44 }} disabled={removing} onPress={() => onRemove(item.id)}>
              Elimina
            </Button>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function Queue() {
  const t = useTheme();
  const items = useUploadQueue();
  const [removing, setRemoving] = useState<number | null>(null);
  const hasFinished = items.some((i) => queueOutcome(i) === "ok");
  // uploadQueue.remove elimina lo scontrino sul server: solo da "Elimina" di un elemento fallito.
  const remove = async (id: number) => {
    setRemoving(id);
    try {
      await uploadQueue.remove(id);
    } catch {
      toast.error(queueErrorMessage("DELETE_FAILED"));
    } finally {
      setRemoving(null);
    }
  };
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }} accessibilityRole="header">
          <Txt size="lg" weight="semibold">Coda di caricamento</Txt>
          {items.length ? <Txt size="sm" tone="muted">({items.length})</Txt> : null}
        </View>
        {hasFinished ? <Button variant="ghost" style={{ height: 44 }} onPress={() => uploadQueue.clearFinished()}>Rimuovi completati</Button> : null}
      </View>
      {hasActiveUploads(items) ? (
        <Txt size="xs" tone="muted">Ci sono caricamenti in corso: se esci dalla pagina verranno interrotti.</Txt>
      ) : null}
      {items.length === 0 ? (
        <View
          style={{
            flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderStyle: "dashed", borderColor: t.border,
            borderRadius: radius.xl, padding: 16,
          }}
        >
          <Icon name="inbox" size={16} color={t.mutedForeground} />
          <Txt size="sm" tone="muted" style={{ flex: 1 }}>Nessun file in coda. Le foto e i file che aggiungi compaiono qui.</Txt>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {sortQueue(items).map((item) => (
            <QueueCard key={item.id} item={item} removing={removing === item.id} onRemove={(id) => void remove(id)} />
          ))}
        </View>
      )}
    </View>
  );
}

// ---------------------------------------------------------------- pagina

export default function Add() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [mode, setMode] = useState<Mode>(params.tab === "manual" ? "manual" : "camera");
  const shared = useShared("receipt");
  // Il redirect da /receipt/manual può arrivare con la schermata già montata.
  useEffect(() => {
    if (params.tab === "manual") setMode("manual");
  }, [params.tab]);

  const uploadShared = () => {
    uploadQueue.add(shared!.map((f) => ({ uris: [f.uri], name: f.name, source: "file" as const })));
    clearShared();
  };

  return (
    <Screen>
      <PageHeader
        title="Aggiungi scontrino"
        description="Foto, file o inserimento manuale. I dati letti dall'IA possono contenere errori: controllali."
      />
      {shared ? (
        <Card title="File condivisi" hint="Ogni file è uno scontrino.">
          {shared.map((f) => <Txt key={f.uri}>{f.name ?? "File"}</Txt>)}
          <Button kind="brand" title="Carica" onPress={uploadShared} />
          <Button kind="secondary" title="Annulla" onPress={clearShared} />
        </Card>
      ) : null}
      <View style={{ gap: 24 }}>
        <Tabs full value={mode} options={MODES} labels={MODE_LABEL} icons={MODE_ICON} onChange={setMode} />
        <Txt size="xs" tone="muted" style={{ marginTop: -12 }}>
          Le foto e i file che carichi vengono inviati a un provider di IA per essere letti.{" "}
          <Txt size="xs" tone="muted" style={{ textDecorationLine: "underline" }} onPress={() => void Linking.openURL(`${LEGAL_URL}#uso`)}>
            Come usiamo l'IA
          </Txt>
        </Txt>
        {mode === "manual" ? (
          <ManualTab />
        ) : (
          <View style={{ gap: 32 }}>
            {mode === "camera" ? <CameraTab /> : <FileTab />}
            <Queue />
          </View>
        )}
      </View>
    </Screen>
  );
}
