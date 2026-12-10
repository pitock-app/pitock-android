import type { components } from "@/lib/schema";
import { Badge } from "./components";
import { RECEIPT_SOURCE_LABEL, RECEIPT_STATUS_LABEL } from "./labels";

type S = components["schemas"];

/**
 * StatusBadge della web: icona e testo, non solo colore. extracted bg-brand + circle-check;
 * failed destructive + circle-alert; pending_upload outline + cloud-upload; uploaded secondary
 * + clock; processing secondary + Loader2 animate-spin.
 */
export function ReceiptStatusBadge({ status }: { status: S["ReceiptStatus"] }) {
  const label = RECEIPT_STATUS_LABEL[status];
  switch (status) {
    case "extracted": return <Badge variant="brand" icon="circle-check" label={label} />;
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
