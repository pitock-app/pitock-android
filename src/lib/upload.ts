import * as Crypto from "expo-crypto";
import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { api } from "./api";
import { unwrap } from "./client";
import { ApiError } from "./errors";
import { MAX_UPLOAD_BYTES, sniffMimeType, toHex, type MimeType } from "./files";
import { jpegsToPdf } from "./pdf";
import { supabase } from "./supabase";

export interface PickedFile {
  /** Più foto = parti dello stesso scontrino, unite in un PDF. */
  uris: string[];
  name?: string | null;
  source: "camera" | "file";
}

/** Ricodifica in JPEG: raddrizza la foto e, con `width`, la riduce. */
async function toJpeg(uri: string, width?: number) {
  const context = ImageManipulator.manipulate(uri);
  let image = await context.renderAsync();
  if (width && image.width > width) image = await context.resize({ width }).renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  const file = new File(saved.uri);
  try {
    const bytes: Uint8Array = new Uint8Array(await file.arrayBuffer());
    return { bytes, width: saved.width, height: saved.height };
  } finally {
    file.delete();
  }
}

async function prepare(uris: string[]): Promise<{ bytes: Uint8Array; mimeType: MimeType }> {
  if (uris.length > 1) {
    const pages = [];
    for (const uri of uris) pages.push(await toJpeg(uri, 1600));
    return { bytes: jpegsToPdf(pages), mimeType: "application/pdf" };
  }
  const uri = uris[0]!;
  const file = new File(uri);
  const bytes: Uint8Array = new Uint8Array(await file.arrayBuffer());
  const mimeType = sniffMimeType(bytes);
  // HEIC e altri formati, o foto troppo grandi: diventano JPEG. I PDF restano invariati.
  if (!mimeType || (mimeType !== "application/pdf" && bytes.length > MAX_UPLOAD_BYTES)) {
    try {
      const jpeg = await toJpeg(uri, 3000);
      return { bytes: jpeg.bytes, mimeType: "image/jpeg" };
    } catch {
      throw new ApiError("PREPARE_FAILED", 0, "Formato non supportato");
    }
  }
  return { bytes, mimeType };
}

export interface UploadHooks {
  /** Fase in corso, come gli stati della coda della web; "uploading" arriva con onTarget. */
  onStep?(step: "preparing" | "hashing" | "requesting" | "completing"): void;
  /** Scontrino creato sul server: inizia il caricamento del file. */
  onTarget?(target: { receiptId: string; sizeBytes: number }): void;
  /** Avanzamento dell'upload, 0–1. */
  onProgress?(progress: number): void;
}

/** Carica un file e avvia l'estrazione. Restituisce l'id dello scontrino. */
export async function uploadReceipt(picked: PickedFile, hooks: UploadHooks = {}): Promise<string> {
  hooks.onStep?.("preparing");
  const { bytes, mimeType } = await prepare(picked.uris);
  if (bytes.length > MAX_UPLOAD_BYTES) throw new ApiError("FILE_TOO_LARGE", 413, "File troppo grande");

  const body = bytes.slice().buffer as ArrayBuffer;
  hooks.onStep?.("hashing");
  const sha256 = toHex(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, body));
  const name = picked.name?.trim().slice(0, 255);
  hooks.onStep?.("requesting");
  const target = await unwrap(
    api.POST("/v1/receipts/upload-url", {
      body: {
        source: picked.source,
        sha256,
        mimeType,
        sizeBytes: bytes.length,
        ...(picked.source === "camera" ? { capturedAt: new Date().toISOString() } : {}),
        ...(name ? { originalFilename: name } : {}),
      },
    }),
  );
  hooks.onTarget?.({ receiptId: target.receiptId, sizeBytes: bytes.length });
  // shortcut: uploadToSignedUrl non dà l'avanzamento, quindi solo 0 e 1; per una barra vera serve un PUT con XHR.
  hooks.onProgress?.(0);
  const { error } = await supabase.storage
    .from("receipts")
    .uploadToSignedUrl(target.path, target.token, body, { contentType: mimeType });
  if (error) throw new ApiError("UPLOAD_FAILED", 0, error.message);
  hooks.onProgress?.(1);

  hooks.onStep?.("completing");
  await unwrap(
    api.POST("/v1/receipts/{id}/complete", { params: { path: { id: target.receiptId } } }),
  );
  return target.receiptId;
}
