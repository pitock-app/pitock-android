export interface JpegPage {
  bytes: Uint8Array;
  width: number;
  height: number;
}

/** PDF con un JPEG per pagina: unisce le foto di uno scontrino lungo in un solo file. */
export function jpegsToPdf(pages: JpegPage[]): Uint8Array {
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (data: string | Uint8Array) => {
    const bytes =
      typeof data === "string" ? Uint8Array.from(data, (c) => c.charCodeAt(0) & 0xff) : data;
    chunks.push(bytes);
    length += bytes.length;
  };
  const object = (id: number, write: () => void) => {
    offsets[id] = length;
    push(`${id} 0 obj\n`);
    write();
    push("\nendobj\n");
  };

  push("%PDF-1.4\n");
  object(1, () => push("<< /Type /Catalog /Pages 2 0 R >>"));
  // Ogni pagina usa tre oggetti: pagina, contenuto e immagine.
  const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ");
  object(2, () => push(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`));
  pages.forEach(({ bytes, width, height }, i) => {
    const id = 3 + i * 3;
    const w = 595;
    const h = Math.round((height / width) * w);
    const draw = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`;
    object(id, () =>
      push(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Contents ${id + 1} 0 R ` +
          `/Resources << /XObject << /Im0 ${id + 2} 0 R >> >> >>`,
      ),
    );
    object(id + 1, () => push(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`));
    object(id + 2, () => {
      push(
        `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} ` +
          `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`,
      );
      push(bytes);
      push("\nendstream");
    });
  });

  const xref = length;
  push(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let id = 1; id < offsets.length; id++) {
    push(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  }
  push(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}
