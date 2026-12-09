import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, View } from "react-native";
import {
  Button, Card, Choice, DateField, EmptyState, ErrorCard, ErrorText, Field, Line, Loading,
  PageHeader, Row, Screen, Txt,
} from "@/ui/components";
import { api, type Schemas } from "@/lib/api";
import {
  accountFlows, guessKind, KIND_LABEL, OUTCOME_LABEL, type BankAccountKind, type Reconciliation,
} from "@/lib/bank";
import { unwrap } from "@/lib/client";
import { ApiError, errorMessage } from "@/lib/errors";
import { capitalize, formatDate, money } from "@/lib/format";

/** Il corpo JSON passa da Vercel (max 4,5 MB): 3 MB di file diventano 4 MB in base64. */
const MAX_FILE_BYTES = 3 * 1024 * 1024;
const TYPES = [
  "text/*", "application/pdf", "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.oasis.opendocument.spreadsheet",
];
const KINDS = Object.keys(KIND_LABEL) as BankAccountKind[];
const day = (key: string) => formatDate(`${key}T12:00:00Z`);
const count = (n: number) => (n === 1 ? "1 movimento" : `${n} movimenti`);

export default function Accounts() {
  const accounts = useQuery({
    queryKey: ["bankAccounts"],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/bank-accounts", { signal })),
  });
  return (
    <Screen onRefresh={() => accounts.refetch()}>
      <PageHeader
        title="Riconciliazione"
        description="Movimenti dei tuoi conti confrontati con gli scontrini, senza contare due volte la stessa spesa."
      />
      <Card
        title="Conti"
        hint="Aggiungi ogni conto, carta o app di pagamento e carica i movimenti esportati. Puoi ricaricare un export sovrapposto: i movimenti già presenti non si duplicano."
      >
        <Txt size={13} tone="muted">
          Formati: CSV, Excel (xlsx, xls), PDF, Markdown. I PDF li legge l'IA: servono fino a un
          minuto e consumano la quota come uno scontrino.
        </Txt>
        {accounts.isError ? (
          <ErrorCard error={accounts.error} retry={accounts.refetch} />
        ) : !accounts.data ? (
          <Loading />
        ) : accounts.data.items.length === 0 ? (
          <EmptyState
            icon="landmark"
            title="Nessun conto"
            description="Aggiungi un conto e carica il CSV dei movimenti esportato dalla banca."
          />
        ) : (
          accounts.data.items.map((account) => <Account key={account.id} account={account} />)
        )}
        <NewAccount />
      </Card>
      {accounts.data?.items.length ? <Summary /> : null}
    </Screen>
  );
}

/** Ogni modifica a conti o movimenti cambia elenco, riconciliazione e dashboard. */
const useRefresh = () => {
  const client = useQueryClient();
  return () => client.invalidateQueries();
};

function NewAccount() {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<BankAccountKind>("bank");
  const [kindTouched, setKindTouched] = useState(false);
  const refresh = useRefresh();
  const create = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/bank-accounts", { body: { name: name.trim(), kind } })),
    onSuccess: () => {
      setName("");
      setKind("bank");
      setKindTouched(false);
    },
    onSettled: refresh,
  });
  return (
    <View style={{ gap: 8 }}>
      <Field
        label="Nome del conto" value={name} maxLength={60} placeholder="UniCredit, Revolut, PayPal…"
        onChangeText={(value) => {
          setName(value);
          if (!kindTouched) setKind(guessKind(value));
        }}
      />
      <Txt size={13} tone="muted">
        Il nome compare nelle descrizioni degli altri conti: aiuta a riconoscere ricariche e
        doppioni.
      </Txt>
      <Choice
        label="Tipo" options={KINDS} labels={KIND_LABEL} value={kind}
        onChange={(next) => {
          if (!next) return;
          setKind(next);
          setKindTouched(true);
        }}
      />
      <ErrorText
        error={
          create.error instanceof ApiError && create.error.code === "DUPLICATE"
            ? "Esiste già un conto con questo nome."
            : create.error
        }
      />
      <Button
        kind="brand" title="Aggiungi conto" busy={create.isPending} disabled={!name.trim()}
        onPress={() => create.mutate()}
      />
    </View>
  );
}

function Account({ account }: { account: Schemas["BankAccount"] }) {
  const refresh = useRefresh();
  const [notes, setNotes] = useState<string[]>([]);
  const upload = useMutation({
    mutationFn: async () => {
      const picked = await DocumentPicker.getDocumentAsync({
        type: TYPES, multiple: true, copyToCacheDirectory: true,
      });
      if (picked.canceled) return;
      const out: string[] = [];
      for (const asset of picked.assets) {
        try {
          const file = new File(asset.uri);
          if ((asset.size ?? file.size ?? 0) > MAX_FILE_BYTES) {
            out.push(`${asset.name}: file troppo grande (massimo 3 MB).`);
            continue;
          }
          const res = await unwrap(
            api.POST("/v1/bank-accounts/{id}/import", {
              params: { path: { id: account.id } },
              body: { fileName: asset.name, data: await file.base64() },
            }),
          );
          out.push(
            `${asset.name}: ${res.imported === 1 ? "1 movimento importato" : `${res.imported} movimenti importati`}` +
              (res.duplicates ? `, ${res.duplicates} già presenti` : "") +
              (res.inverted ? ". Gli importi positivi sono stati letti come spese." : ""),
          );
        } catch (err) {
          out.push(`${asset.name}: ${errorMessage(err)}`);
        }
      }
      setNotes(out);
      await refresh();
    },
  });
  const remove = useMutation({
    mutationFn: () =>
      unwrap(api.DELETE("/v1/bank-accounts/{id}", { params: { path: { id: account.id } } })),
    onSuccess: refresh,
  });
  const confirmRemove = () =>
    Alert.alert(
      `Eliminare ${account.name}?`,
      "Il conto e tutti i suoi movimenti verranno cancellati. Gli scontrini restano.",
      [
        { text: "Annulla", style: "cancel" },
        { text: "Elimina", style: "destructive", onPress: () => remove.mutate() },
      ],
    );
  return (
    <View style={{ gap: 8 }}>
      <Line
        title={account.name}
        detail={[
          KIND_LABEL[account.kind],
          count(account.transactionCount),
          account.firstDate && account.lastDate
            ? `dal ${day(account.firstDate)} al ${day(account.lastDate)}`
            : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      />
      <Row>
        <Button
          kind="secondary" title={upload.isPending ? "Lettura…" : "Carica estratto"}
          busy={upload.isPending} onPress={() => upload.mutate()}
        />
        <Button kind="danger" title="Elimina" busy={remove.isPending} onPress={confirmRemove} />
      </Row>
      {notes.map((note) => <Txt key={note} size={13}>{note}</Txt>)}
      <ErrorText error={upload.error ?? remove.error} />
    </View>
  );
}

function Summary() {
  const router = useRouter();
  // Vuote = periodo di default del backend (ultimi 3 mesi).
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [all, setAll] = useState(false);
  const refresh = useRefresh();
  const query = { ...(from ? { from } : {}), ...(to ? { to } : {}) };
  const rec = useQuery({
    queryKey: ["reconciliation", query],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/reconciliation", { signal, params: { query } })),
    placeholderData: keepPreviousData,
  });
  const categorize = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/bank-accounts/categorize")),
    onSuccess: refresh,
  });
  const data = rec.data;
  const uncategorized = data
    ? new Set(
        data.transactions.filter((r) => r.amount < 0 && r.category === null).map((r) => r.description),
      ).size
    : 0;
  const row = (r: Reconciliation["transactions"][number], outcome: boolean) => (
    <Line
      key={r.id}
      title={r.counterparty ? `${r.counterparty} · ${r.description}` : r.description}
      detail={[
        day(r.date),
        r.accountName,
        r.category ? capitalize(r.category) : null,
        outcome ? OUTCOME_LABEL[r.kind] + (r.merchantName ? ` · ${r.merchantName}` : "") : null,
      ]
        .filter(Boolean)
        .join(" · ")}
      value={money(r.amount)}
      onPress={
        outcome && r.receiptId
          ? () => router.push({ pathname: "/receipt/[id]", params: { id: r.receiptId! } })
          : undefined
      }
    />
  );

  return (
    <Card
      title="Riconciliazione"
      hint="Ogni spesa contata una volta: giroconti tra i tuoi conti, saldo della carta e addebiti doppi sono esclusi; le spese con uno scontrino sono già nei tuoi scontrini. Le spese senza scontrino compaiono anche in dashboard, con fonte «Conto»."
    >
      <Row>
        <DateField label="Dal" value={from || data?.from || ""} onChange={setFrom} />
        <DateField label="Al" value={to || data?.to || ""} onChange={setTo} />
      </Row>
      {rec.isError && !data ? (
        <ErrorCard error={rec.error} retry={rec.refetch} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          {rec.isPlaceholderData ? <Loading /> : null}
          <Txt tone="muted">Spesa complessiva</Txt>
          <Txt bold size={30}>{money(data.totals.spending)}</Txt>
          <Txt size={13} tone="muted">Scontrini + spese senza scontrino</Txt>
          <Line title="Scontrini" value={money(data.totals.receipts)} />
          <Line title="Spese senza scontrino" value={money(data.totals.uncovered)} />
          <Line
            title="Escluse"
            detail={`Giroconti ${money(data.totals.transfers)} · saldi carta ${money(data.totals.settlements)} · doppioni ${money(data.totals.duplicates)}`}
            value={money(data.totals.transfers + data.totals.settlements + data.totals.duplicates)}
          />

          <Txt bold>Come si spostano i soldi</Txt>
          <Txt size={13} tone="muted">
            Dalle entrate ai conti, tra un conto e l'altro e infine alle spese. Tra due conti
            conta il saldo netto.
          </Txt>
          {accountFlows(data).map((f) => (
            <Line key={`${f.from}-${f.to}`} title={`${f.from} › ${f.to}`} value={money(f.value)} />
          ))}

          <Txt bold>Spese senza scontrino</Txt>
          {uncategorized ? (
            <>
              <Button
                kind="secondary" busy={categorize.isPending}
                title={
                  uncategorized === 1
                    ? "Classifica 1 spesa con l'IA"
                    : `Classifica ${uncategorized} spese con l'IA`
                }
                onPress={() => categorize.mutate()}
              />
              <Txt size={13} tone="muted">
                Categoria ed esercente servono alla dashboard. Di solito si classificano da sole
                dopo il caricamento.
              </Txt>
            </>
          ) : null}
          {categorize.data ? (
            <Txt size={13}>
              {categorize.data.categorized === 1
                ? "1 descrizione classificata"
                : `${categorize.data.categorized} descrizioni classificate`}
            </Txt>
          ) : null}
          <ErrorText error={categorize.error} />
          {data.transactions.some((r) => r.kind === "expense") ? (
            data.transactions.filter((r) => r.kind === "expense").map((r) => row(r, false))
          ) : (
            <Txt tone="muted">Nessuna spesa senza scontrino nel periodo.</Txt>
          )}

          <Button
            kind="secondary"
            title={`${all ? "Nascondi" : "Mostra"} tutti i movimenti (${data.transactions.length})`}
            onPress={() => setAll(!all)}
          />
          {all ? data.transactions.map((r) => row(r, true)) : null}
        </>
      )}
    </Card>
  );
}
