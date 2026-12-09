import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, View } from "react-native";
import {
  Button, Card, Choice, EmptyState, ErrorText, Line, PageHeader, Screen, Txt,
} from "@/ui/components";
import { Icon, type IconName } from "@/ui/icons";
import { useTheme } from "@/ui/theme";
import { uploadQueue, useUploadQueue } from "@/lib/upload-queue";

const STATUS = {
  waiting: "In attesa",
  uploading: "Caricamento…",
  done: "Caricato: lettura in corso",
  duplicate: "Già caricato",
  error: "Non riuscito",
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

export default function Add() {
  const router = useRouter();
  const [mode, setMode] = useState<(typeof MODES)[number]>("camera");
  const queue = useUploadQueue();
  const [parts, setParts] = useState<string[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [denied, setDenied] = useState(false);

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
      <Choice
        label="Modo" hideLabel options={MODES} value={mode} labels={MODE_LABEL}
        onChange={(next) => next && setMode(next)}
      />
      {mode === "camera" ? (
        <View style={{ alignItems: "center", gap: 12, paddingVertical: 12 }}>
          <Circle icon="camera" />
          <Txt tone="muted" style={{ textAlign: "center" }}>
            Inquadra lo scontrino su uno sfondo scuro e ben illuminato. Se è lungo, scatta più foto
            dall'alto in basso: diventano un solo PDF.
          </Txt>
          <Button
            kind="brand"
            title={parts.length ? "Aggiungi un'altra parte" : "Scatta una foto"}
            onPress={takePhoto}
          />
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
              <Txt tone="muted">oppure carica una foto dal dispositivo</Txt>
              <Button kind="secondary" title="Carica una foto" onPress={pickImages} />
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
        <EmptyState
          icon="inbox"
          title="Nessun file in coda"
          description="Le foto e i file che aggiungi compaiono qui."
        />
      ) : null}
      {queue.length ? (
        <Card hint="Tieni aperta l'app fino alla fine dei caricamenti.">
          {queue.map((q) => (
            <Card key={q.id}>
              <Line
                title={q.file.name ?? (q.file.uris.length > 1 ? "Foto in più parti" : "Foto")}
                detail={q.error ?? STATUS[q.status]}
                onPress={
                  q.receiptId
                    ? () =>
                        router.push({ pathname: "/receipt/[id]", params: { id: q.receiptId! } })
                    : undefined
                }
              />
              {q.status === "error" ? (
                <Button
                  kind="secondary" title="Riprova" onPress={() => uploadQueue.retry(q.id)}
                />
              ) : null}
              {q.status !== "uploading" ? (
                <Button
                  kind="secondary"
                  title="Togli dall'elenco"
                  onPress={() => uploadQueue.remove(q.id)}
                />
              ) : null}
            </Card>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
