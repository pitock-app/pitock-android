import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Linking } from "react-native";
import { Button, Card, ErrorText, Line, Screen, Txt } from "@/ui/components";
import { uploadQueue, useUploadQueue } from "@/lib/upload-queue";

const STATUS = {
  waiting: "In attesa",
  uploading: "Caricamento…",
  done: "Caricato: lettura in corso",
  duplicate: "Già caricato",
  error: "Non riuscito",
} as const;

export default function Add() {
  const router = useRouter();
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
      <Card
        title="Foto"
        hint="Se lo scontrino è lungo, scatta più foto dall'alto in basso: diventano un solo PDF."
      >
        <Button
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
        ) : null}
      </Card>
      <Card title="File" hint="JPG, PNG, WebP o PDF fino a 10 MB. Ogni file è uno scontrino.">
        <Button kind="secondary" title="Scegli dalla galleria" onPress={pickImages} />
        <Button kind="secondary" title="Scegli immagini o PDF" onPress={pickDocuments} />
      </Card>
      <Card title="Manuale" hint="Non usa l'AI.">
        <Button
          kind="secondary"
          title="Inserisci a mano"
          onPress={() => router.push("/receipt/manual")}
        />
      </Card>
      <ErrorText error={error} />
      {queue.length ? (
        <Card title="Caricamenti" hint="Tieni aperta l'app fino alla fine dei caricamenti.">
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
      <Txt size={13} tone="muted">
        I file vengono letti da un modello di AI, che può sbagliare: controlla i dati.
      </Txt>
    </Screen>
  );
}
