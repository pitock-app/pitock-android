import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Screen } from "@/ui/components";
import { BackLink, ReceiptFormView } from "@/ui/receipt-form";
import { api } from "@/lib/api";
import { unwrap } from "@/lib/client";
import { emptyForm, toManualInput } from "@/lib/receipt-form";

export default function Manual() {
  const router = useRouter();
  const client = useQueryClient();
  const [initial] = useState(emptyForm);
  return (
    <Screen top>
      <BackLink />
      <ReceiptFormView submitLabel="Salva scontrino"
        initial={initial}
        onSave={async (form) => {
          const created = await unwrap(
            api.POST("/v1/receipts/manual", { body: toManualInput(form) }),
          );
          void client.invalidateQueries();
          router.replace({ pathname: "/receipt/[id]", params: { id: created.receipt.id } });
        }}
      />
    </Screen>
  );
}
