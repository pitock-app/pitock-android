import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import {
  Button, Card, ErrorText, Line, PageHeader, Screen, Txt,
} from "@/ui/components";
import { Icon, type IconName } from "@/ui/icons";
import { useTheme } from "@/ui/theme";
import { clearShared, useShared } from "@/lib/share-intent";
import { uploadQueue, useUploadQueue } from "@/lib/upload-queue";
import { queueErrorMessage } from "@/lib/errors";

const STATUS = {
  queued: "In coda",
  preparing: "Preparazione",
  hashing: "Controllo",
  requesting: "Preparazione caricamento",
  uploading: "Caricamento",
  completing: "Conferma",
  processing: "In elaborazione",
  done: "Pronto",
  failed: "Errore",
  duplicate: "Duplicato",
} as const;

const MODES = ["camera", "file", "manual"] as const;
const MODE_LABEL = { camera: "Foto", file: "File", manual: "Manuale" } as const;

/** Icona in un cerchio tenue, come nei tab del sito. */
function Circle({ icon }: { icon: IconName }) {
  const t = useTheme();
  return (
    <View
      style={{
        width: 48, height: 48, borderRadius: 24, backgroundColor: t.soft, alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Icon name={icon} size={22} color={t.muted} />
    </View>
  );
}

/** Tre schede a larghezza uguale, ognuna con la sua icona, come i tab del sito. */
function Modes({ value, onChange }: { value: (typeof MODES)[number]; onChange: (m: (typeof MODES)[number]) => void }) {
  const t = useTheme();
  const icon = { camera: "camera", file: "file", manual: "pencil" } as const;
  return (
    <View
      accessibilityRole="radiogroup"
      style={{ flexDirection: "row", backgroundColor: t.soft, borderRadius: 14, padding: 4, gap: 4 }}
    >
      {MODES.map((m) => {
        const on = m === value;
        return (
          <Pressable
            key={m} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onChange(m)}
            style={{
              flex: 1, minHeight: 44, borderRadius: 11, flexDirection: "row", gap: 8, alignItems: "center",
              justifyContent: "center", backgroundColor: on ? t.card : "transparent", elevation: on ? 1 : 0,
            }}
          >
            <Icon name={icon[m]} size={16} color={on ? t.text : t.muted} />
            <Txt tone={on ? "text" : "muted"} style={{ fontWeight: on ? "600" : "400" }}>{MODE_LABEL[m]}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function Add() {
  const t = useTheme();
  const router = useRouter();
  const [mode, setMode] = useState<(typeof MODES)[number]>("camera");
  const queue = useUploadQueue();
  const [parts, setParts] = useState<string[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [denied, setDenied] = useState(false);
  const shared = useShared("receipt");

  const addParts = (result: ImagePicker.ImagePickerResult) => {
    if (!result.canceled) setParts((old) => [...old, ...result.assets.map((a) => a.uri)]);
  };

  useEffect(() => {
    // Android può chiudere l'app mentre la fotocamera è aperta: qui si recupera lo scatto.
    void ImagePicker.getPendingResultAsync()
      .then((result) => {
        if (result && "canceled" in result) addParts(result);
      })
      .catch(() => undefined);
  }, []);

  const attempt = (action: () => Promise<void>) => {
    setError(null);
    action().catch(setError);
  };

  const takePhoto = () =>
    attempt(async () => {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      setDenied(!permission.granted);
      if (permission.granted) {
        addParts(await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.9 }));
      }
    });

  const pickImages = () =>
    attempt(async () => {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
      });
      if (result.canceled) return;
      uploadQueue.add(
        result.assets.map((a) => ({ uris: [a.uri], name: a.fileName, source: "file" as const })),
      );
    });

  const pickDocuments = () =>
    attempt(async () => {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["image/*", "application/pdf"],
        multiple: true,
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      uploadQueue.add(
        result.assets.map((a) => ({ uris: [a.uri], name: a.name, source: "file" as const })),
      );
    });

  const uploadShared = () => {
    uploadQueue.add(shared!.map((f) => ({ uris: [f.uri], name: f.name, source: "file" as const })));
    clearShared();
  };

  const uploadParts = () => {
    uploadQueue.add([{ uris: parts, source: "camera" }]);
    setParts([]);
  };

  return (
    <Screen>
      <PageHeader
        title="Aggiungi scontrino"
        description="Foto, file o inserimento manuale. I dati vengono letti da un modello di IA e possono contenere errori: controllali."
      />
      {shared ? (
        <Card title="File condivisi" hint="Ogni file è uno scontrino.">
          {shared.map((f) => <Txt key={f.uri}>{f.name ?? "File"}</Txt>)}
          <Button kind="brand" title="Carica" onPress={uploadShared} />
          <Button kind="secondary" title="Annulla" onPress={clearShared} />
        </Card>
      ) : null}
      <Modes value={mode} onChange={setMode} />
      {mode === "camera" ? (
        <View style={{ alignItems: "center", gap: 12, paddingVertical: 12 }}>
          <Pressable
            accessibilityRole="button" onPress={takePhoto}
            style={{
              alignSelf: "stretch", minHeight: 56, borderRadius: 12, backgroundColor: t.brand,
              flexDirection: "row", gap: 10, alignItems: "center", justifyContent: "center",
            }}
          >
            <Icon name="camera" size={20} color={t.onBrand} />
            <Txt size={18} style={{ color: t.onBrand }}>
              {parts.length ? "Aggiungi un'altra parte" : "Scatta foto"}
            </Txt>
          </Pressable>
          <Txt size={14} tone="muted" style={{ textAlign: "center" }}>
            Si apre la fotocamera del telefono.
          </Txt>
          {denied ? (
            <>
              <Txt tone="danger">Per scattare serve il permesso della fotocamera.</Txt>
              <Button
                kind="secondary"
                title="Apri le impostazioni di Android"
                onPress={() => void Linking.openSettings()}
              />
            </>
          ) : null}
          {parts.length ? (
            <>
              <Txt>{parts.length === 1 ? "1 foto pronta" : `${parts.length} parti pronte`}</Txt>
              <Button title="Carica lo scontrino" onPress={uploadParts} />
              <Button
                kind="secondary"
                title="Togli l'ultima foto"
                onPress={() => setParts(parts.slice(0, -1))}
              />
            </>
          ) : (
            <>
              <Txt size={14} tone="muted">oppure carica una foto dal dispositivo</Txt>
              <Pressable
                accessibilityRole="button" onPress={pickImages}
                style={{
                  minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: t.border, backgroundColor: t.card,
                  flexDirection: "row", gap: 8, alignItems: "center", paddingHorizontal: 16,
                }}
              >
                <Icon name="image" size={16} color={t.text} />
                <Txt size={14}>Carica una foto</Txt>
              </Pressable>
            </>
          )}
        </View>
      ) : mode === "file" ? (
        <View style={{ alignItems: "center", gap: 12, paddingVertical: 12 }}>
          <Circle icon="file" />
          <Txt tone="muted" style={{ textAlign: "center" }}>
            JPG, PNG, WebP o PDF fino a 10 MB. Ogni file è uno scontrino.
          </Txt>
          <Button kind="brand" title="Scegli immagini o PDF" onPress={pickDocuments} />
          <Button kind="secondary" title="Scegli dalla galleria" onPress={pickImages} />
        </View>
      ) : (
        <View style={{ alignItems: "center", gap: 12, paddingVertical: 12 }}>
          <Circle icon="pencil" />
          <Txt tone="muted" style={{ textAlign: "center" }}>
            Esercente, data, totale e righe a mano. Non usa l'IA.
          </Txt>
          <Button
            kind="brand" title="Inserisci a mano" onPress={() => router.push("/receipt/manual")}
          />
        </View>
      )}
      <ErrorText error={error} />
      <Txt size={20} bold accessibilityRole="header">Coda di caricamento</Txt>
      {queue.length === 0 ? (
        <View
          style={{
            flexDirection: "row", gap: 12, alignItems: "center", borderWidth: 1, borderColor: t.border,
            borderRadius: 12, padding: 16, backgroundColor: t.card,
          }}
        >
          <Icon name="inbox" size={18} color={t.muted} />
          <Txt size={14} style={{ flex: 1 }}>Nessun file in coda. Le foto e i file che aggiungi compaiono qui.</Txt>
        </View>
      ) : null}
      {queue.length ? (
        <Card hint="Tieni aperta l'app fino alla fine dei caricamenti.">
          {queue.map((q) => (
            <Card key={q.id}>
              <Line
                title={q.file.name ?? (q.file.uris.length > 1 ? "Foto in più parti" : "Foto")}
                detail={q.errorCode ? queueErrorMessage(q.errorCode) : STATUS[q.status]}
                onPress={
                  q.receiptId
                    ? () =>
                        router.push({ pathname: "/receipt/[id]", params: { id: q.receiptId! } })
                    : undefined
                }
              />
              {q.status === "failed" ? (
                <Button
                  kind="secondary" title="Riprova" onPress={() => uploadQueue.retry(q.id)}
                />
              ) : null}
              {q.status !== "uploading" ? (
                <Button
                  kind="secondary"
                  title="Togli dall'elenco"
                  onPress={() => uploadQueue.dismiss(q.id)}
                />
              ) : null}
            </Card>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
