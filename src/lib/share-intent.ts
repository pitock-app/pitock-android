import { useRouter } from "expo-router";
import { ShareIntentModule } from "expo-share-intent";
import { useEffect, useSyncExternalStore } from "react";
import { Alert } from "react-native";

export interface SharedFile {
  uri: string;
  name: string | null;
  mimeType: string | null;
  size: number | null;
}
export type ShareTarget = "receipt" | "statement";

interface NativeFile {
  contentUri?: string;
  fileName?: string | null;
  mimeType?: string | null;
  fileSize?: string | null;
}

/** File condivisi da altre app (menu "Condividi" di Android). */
export function sharedFiles(value: unknown): SharedFile[] {
  const files = (value as { files?: unknown[] } | null)?.files ?? [];
  // Il modulo nativo a volte mette nell'array anche voci che non sono file: si tengono solo quelle con un URI.
  return files
    .filter((f): f is NativeFile => typeof (f as NativeFile)?.contentUri === "string")
    // contentUri e non filePath: dal percorso su disco Android non lascia leggere senza permessi.
    .map((f) => ({
      uri: f.contentUri!,
      name: f.fileName ?? null,
      mimeType: f.mimeType ?? null,
      size: f.fileSize ? Number(f.fileSize) : null,
    }));
}

/** Immagini: scontrini. CSV ed Excel: estratti conto. Con un PDF non si può sapere: si chiede. */
export function guessTarget(files: SharedFile[]): ShareTarget | null {
  const image = (f: SharedFile) => f.mimeType?.startsWith("image/") ?? false;
  const pdf = (f: SharedFile) => f.mimeType === "application/pdf";
  if (files.every(image)) return "receipt";
  if (!files.some((f) => image(f) || pdf(f))) return "statement";
  return null;
}

// File condivisi in attesa che l'utente li carichi: in Aggiungi (scontrini) o in Conti (estratti).
let pending: { target: ShareTarget; files: SharedFile[] } | null = null;
const listeners = new Set<() => void>();
function setPending(next: typeof pending) {
  pending = next;
  listeners.forEach((listener) => listener());
}
export const clearShared = () => setPending(null);

/** I file condivisi in attesa per questa sezione, o null. */
export function useShared(target: ShareTarget): SharedFile[] | null {
  const value = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => pending,
  );
  return value?.target === target ? value.files : null;
}

/** Riceve le condivisioni e apre Aggiungi o Conti. Va usato dopo l'accesso. */
export function useShareIntent() {
  const router = useRouter();
  useEffect(() => {
    if (!ShareIntentModule) return;
    const open = (target: ShareTarget, files: SharedFile[]) => {
      setPending({ target, files });
      router.navigate(target === "receipt" ? "/add" : "/accounts");
    };
    const subscription = ShareIntentModule.addListener("onChange", ({ value }) => {
      const files = sharedFiles(value);
      if (!files.length) return;
      const target = guessTarget(files);
      if (target) return open(target, files);
      Alert.alert("Che cosa hai condiviso?", files.map((f) => f.name ?? "File").join("\n"), [
        { text: "Annulla", style: "cancel" },
        { text: "Estratto conto", onPress: () => open("statement", files) },
        { text: "Scontrino", onPress: () => open("receipt", files) },
      ]);
    });
    // App aperta dalla condivisione: il modulo tiene l'intent finché non lo si chiede.
    void ShareIntentModule.getShareIntent("");
    return () => subscription.remove();
  }, [router]);
}
