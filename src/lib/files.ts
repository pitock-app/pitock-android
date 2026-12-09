export type MimeType = "image/jpeg" | "image/png" | "image/webp" | "application/pdf";

/** Limite predefinito dell'API (MAX_UPLOAD_BYTES): il server resta l'autorità. */
export const MAX_UPLOAD_BYTES = 10_485_760;

const startsWith = (bytes: Uint8Array, sig: number[], offset = 0) =>
  sig.every((b, i) => bytes[offset + i] === b);

/** Tipo reale dai primi byte: l'API rifiuta i file con un tipo dichiarato sbagliato. */
export function sniffMimeType(bytes: Uint8Array): MimeType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) return "image/png";
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8))
    return "image/webp";
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf";
  return null;
}

export const toHex = (buffer: ArrayBuffer): string =>
  Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");
