import { useRouter } from "expo-router";
import { ShareIntentModule } from "expo-share-intent";
import { useEffect } from "react";
import { uploadQueue, type QueueItem } from "./upload-queue";

interface SharedFile {
  contentUri?: string;
  fileName?: string | null;
}

/** File condivisi da altre app (menu "Condividi" di Android) come elementi della coda. */
export function sharedFiles(value: unknown): QueueItem["file"][] {
  const files = (value as { files?: unknown[] } | null)?.files ?? [];
  // Il modulo nativo a volte mette nell'array anche voci che non sono file: si tengono solo quelle con un URI.
  return files
    .filter((f): f is SharedFile => typeof (f as SharedFile)?.contentUri === "string")
    // contentUri e non filePath: dal percorso su disco Android non lascia leggere senza permessi.
    .map((f) => ({ uris: [f.contentUri!], name: f.fileName ?? null, source: "file" as const }));
}

/** Mette in coda i file condivisi verso Pitock e apre la scheda Aggiungi. Va usato dopo l'accesso. */
export function useShareIntent() {
  const router = useRouter();
  useEffect(() => {
    if (!ShareIntentModule) return;
    const subscription = ShareIntentModule.addListener("onChange", ({ value }) => {
      const files = sharedFiles(value);
      if (!files.length) return;
      uploadQueue.add(files);
      router.navigate("/add");
    });
    // App aperta dalla condivisione: il modulo tiene l'intent finché non lo si chiede.
    void ShareIntentModule.getShareIntent("");
    return () => subscription.remove();
  }, [router]);
}
