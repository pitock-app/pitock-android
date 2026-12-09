import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Card, ErrorCard, Loading, Screen, Txt } from "@/ui/components";
import { BackLink, ReceiptFormView } from "@/ui/receipt-form";
import { api } from "@/lib/api";
import { unwrap } from "@/lib/client";
import { formFromExtraction, toPatch } from "@/lib/receipt-form";

export default function Edit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const client = useQueryClient();
  const detail = useQuery({
    // Chiave separata dal dettaglio: il suo aggiornamento non cambia il modulo aperto.
    queryKey: ["receipt-edit", id],
    queryFn: () => unwrap(api.GET("/v1/receipts/{id}", { params: { path: { id } } })),
    staleTime: Infinity,
    gcTime: 0,
  });
  const extraction = detail.data?.extraction;
  return (
    <Screen top>
      <BackLink />
      {detail.isPending ? (
        <Loading />
      ) : detail.isError ? (
        <ErrorCard error={detail.error} retry={detail.refetch} />
      ) : extraction ? (
        <ReceiptFormView
          key={extraction.id}
          editing
          initial={formFromExtraction(extraction)}
          onSave={async (form) => {
            await unwrap(
              api.PATCH("/v1/extractions/{id}", {
                params: { path: { id: extraction.id } },
                body: toPatch(form, extraction),
              }),
            );
            void client.invalidateQueries();
            router.back();
          }}
        />
      ) : (
        <Card><Txt>Non ci sono ancora dati da correggere.</Txt></Card>
      )}
    </Screen>
  );
}
