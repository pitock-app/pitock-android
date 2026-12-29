import type { components } from "@/lib/schema";
import { Badge } from "./components";
import { RECEIPT_SOURCE_LABEL, RECEIPT_STATUS_LABEL } from "./labels";

type S = components["schemas"];

/**
 * StatusBadge della web: icona e testo, non solo colore. extracted bg-brand + circle-check;
 * failed destructive + circle-alert; pending_upload outline + cloud-upload; uploaded secondary
 * + clock; processing secondary + Loader2 animate-spin.
 */
export function ReceiptStatusBadge({ status, review }: { status: S["ReceiptStatus"]; review?: S["Review"] }) {
  const label = RECEIPT_STATUS_LABEL[status];
  switch (status) {
    case "extracted":
      // Giallo se la lettura chiede correzioni, verde altrimenti (come la web).
      return review === "attention"
        ? <Badge variant="brand" icon="triangle-alert" label="Da controllare" />
        : <Badge colors={{ bg: "#047857", fg: "#ffffff" }} icon="circle-check" label={label} />;
    case "failed": return <Badge variant="destructive" icon="circle-alert" label={label} />;
    case "pending_upload": return <Badge variant="outline" icon="cloud-upload" label={label} />;
    case "uploaded": return <Badge variant="secondary" icon="clock" label={label} />;
    case "processing": return <Badge variant="secondary" spin label={label} />;
  }
}

const SOURCE_ICON = { camera: "camera", file: "file-text", manual: "pen-line" } as const;

/** SourceBadge della web: outline con camera / file-text / pen-line. */
export const SourceBadge = ({ source }: { source: S["ReceiptSource"] }) => (
  <Badge variant="outline" icon={SOURCE_ICON[source]} label={RECEIPT_SOURCE_LABEL[source]} />
);
