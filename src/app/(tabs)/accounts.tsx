import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, TextInput, View } from "react-native";
import { ChartCard, DataRows, SelectField } from "@/ui/dash";
import { AccountSankey, flowRows } from "@/ui/flow";
import { Icon } from "@/ui/icons";
import { useTheme } from "@/ui/theme";
import {
  Button, Card, DateField, EmptyState, ErrorCard, ErrorText, Line, Loading,
  PageHeader, Row, Screen, Txt,
} from "@/ui/components";
import { api, type Schemas } from "@/lib/api";
import {
  accountFlows, guessKind, KIND_LABEL, OUTCOME_LABEL, type BankAccountKind, type Reconciliation,
} from "@/lib/bank";
import { unwrap } from "@/lib/client";
import { ApiError, errorMessage } from "@/lib/errors";
import { capitalize, formatDate, money } from "@/lib/format";
import { clearShared, useShared } from "@/lib/share-intent";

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
  const shared = useShared("statement");
  return (
    <Screen onRefresh={() => accounts.refetch()}>
      <PageHeader
        title="Riconciliazione"
        description="Movimenti dei tuoi conti confrontati con gli scontrini, senza contare due volte la stessa spesa."
      />
      {shared ? (
        <Card title="Estratto condiviso" hint="Tocca «Importa qui» sul conto giusto, o aggiungi prima il conto.">
          {shared.map((f) => <Txt key={f.uri}>{f.name ?? "File"}</Txt>)}
          <Button kind="secondary" title="Annulla" onPress={clearShared} />
        </Card>
      ) : null}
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
      {accounts.data?.items.length ? <Summary accounts={accounts.data.items} /> : null}
    </Screen>
  );
}

/** Ogni modifica a conti o movimenti cambia elenco, riconciliazione e dashboard. */
const useRefresh = () => {
  const client = useQueryClient();
  return () => client.invalidateQueries();
};

function NewAccount() {
  const t = useTheme();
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
    <View style={{ gap: 12 }}>
      <View style={{ gap: 6 }}>
        <Txt size={14} bold>Nome del conto</Txt>
        <TextInput
          accessibilityLabel="Nome del conto" value={name} maxLength={60}
          onChangeText={(value) => {
            setName(value);
            if (!kindTouched) setKind(guessKind(value));
          }}
          style={{
            minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: t.input, backgroundColor: t.card,
            paddingHorizontal: 14, color: t.text, fontSize: 16,
          }}
        />
      </View>
      <SelectField
        label="Tipo" allLabel={KIND_LABEL[kind]} value={null}
        options={KINDS.filter((k) => k !== kind).map((k) => ({ value: k, label: KIND_LABEL[k] }))}
        onChange={(next) => {
          if (!next) return;
          setKind(next as BankAccountKind);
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
        kind="brand" title="+  Aggiungi conto" busy={create.isPending} disabled={!name.trim()}
        onPress={() => create.mutate()}
      />
      <Txt size={13} tone="muted">
        Il nome compare nelle descrizioni degli altri conti (es. «Revolut», «PayPal»): aiuta a
        riconoscere ricariche e doppioni.
      </Txt>
    </View>
  );
}

function Account({ account }: { account: Schemas["BankAccount"] }) {
  const t = useTheme();
  const refresh = useRefresh();
  const [notes, setNotes] = useState<string[]>([]);
  const shared = useShared("statement");
  const upload = useMutation({
    mutationFn: async () => {
      let assets: { uri: string; name: string; size?: number | null }[];
      if (shared) {
        assets = shared.map((f) => ({ uri: f.uri, name: f.name ?? "estratto", size: f.size }));
        clearShared();
      } else {
        const picked = await DocumentPicker.getDocumentAsync({
          type: TYPES, multiple: true, copyToCacheDirectory: true,
        });
        if (picked.canceled) return;
        assets = picked.assets;
      }
      const out: string[] = [];
      for (const asset of assets) {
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
      <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
        <Pressable
          accessibilityRole="button" disabled={upload.isPending} onPress={() => upload.mutate()}
          style={{
            minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: t.border, backgroundColor: t.card,
            flexDirection: "row", gap: 8, alignItems: "center", paddingHorizontal: 16,
          }}
        >
          {upload.isPending ? <ActivityIndicator color={t.text} /> : <Icon name="upload" size={16} color={t.text} />}
          <Txt>{upload.isPending ? "Lettura…" : shared ? "Importa qui" : "Carica estratto"}</Txt>
        </Pressable>
        <Pressable
          accessibilityRole="button" accessibilityLabel={`Elimina ${account.name}`} onPress={confirmRemove}
          style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
        >
          {remove.isPending ? <ActivityIndicator color={t.text} /> : <Icon name="trash" size={18} color={t.text} />}
        </Pressable>
      </View>
      {notes.map((note) => <Txt key={note} size={13}>{note}</Txt>)}
      <ErrorText error={upload.error ?? remove.error} />
    </View>
  );
}

function Summary({ accounts }: { accounts: Schemas["BankAccount"][] }) {
  const theme = useTheme();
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
  const flows = data ? accountFlows(data) : [];
  const uncategorized = data
    ? new Set(
        data.transactions.filter((r) => r.amount < 0 && r.category === null).map((r) => r.description),
      ).size
    : 0;
  const COLS = [78, 110, 190, 96, 80];
  const table = (rows: Reconciliation["transactions"], outcome: boolean) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View>
        {[null, ...rows].map((r, i) => {
          const cells = r
            ? [
                day(r.date), r.accountName,
                (r.counterparty ? `${r.counterparty} · ` : "") + r.description,
                r.category ? capitalize(r.category) : "", money(r.amount),
                ...(outcome ? [OUTCOME_LABEL[r.kind] + (r.merchantName ? ` · ${r.merchantName}` : "")] : []),
              ]
            : ["Data", "Conto", "Descrizione", "Categoria", "Importo", ...(outcome ? ["Esito"] : [])];
          const link = outcome && r?.receiptId ? r.receiptId : null;
          return (
            <Pressable
              key={r?.id ?? "head"} disabled={!link}
              onPress={link ? () => router.push({ pathname: "/receipt/[id]", params: { id: link } }) : undefined}
              style={{ flexDirection: "row", gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.border }}
            >
              {cells.map((c, j) => (
                <Txt
                  key={j} size={13} bold={!r} numberOfLines={j === 2 ? 2 : 1}
                  style={{ width: j === 5 ? 170 : COLS[j], textAlign: j === 4 ? "right" : "left" }}
                >
                  {c}
                </Txt>
              ))}
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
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
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            <Stat label="Spesa complessiva" value={money(data.totals.spending)} note="Scontrini + spese senza scontrino" />
            <Stat label="Scontrini" value={money(data.totals.receipts)} />
            <Stat label="Spese senza scontrino" value={money(data.totals.uncovered)} />
            <Stat
              label="Escluse"
              value={money(data.totals.transfers + data.totals.settlements + data.totals.duplicates)}
              note={`Giroconti ${money(data.totals.transfers)} · saldi carta ${money(data.totals.settlements)} · doppioni ${money(data.totals.duplicates)}`}
            />
          </View>

          <ChartCard
            title="Come si spostano i soldi"
            description="Dalle entrate ai conti, tra un conto e l'altro (ricariche, saldo della carta) e infine alle spese. Tra due conti conta il saldo netto."
            table={flows.length ? <DataRows rows={flowRows(flows)} /> : undefined}
          >
            <AccountSankey
              flows={flows} accounts={accounts.map((a) => a.name)} income="Entrate" spending="Spese"
            />
          </ChartCard>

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
            table(data.transactions.filter((r) => r.kind === "expense"), false)
          ) : (
            <Txt tone="muted">Nessuna spesa senza scontrino nel periodo.</Txt>
          )}

          <Button
            kind="secondary"
            title={`${all ? "Nascondi" : "Mostra"} tutti i movimenti (${data.transactions.length})`}
            onPress={() => setAll(!all)}
          />
          {all ? table(data.transactions, true) : null}
        </>
      )}
    </Card>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  const t = useTheme();
  return (
    <View
      style={{
        width: "48%", flexGrow: 1, borderRadius: 14, borderWidth: 1, borderColor: t.border,
        backgroundColor: t.card, padding: 14, gap: 4,
      }}
    >
      <Txt size={14} tone="muted">{label}</Txt>
      <Txt bold size={20}>{value}</Txt>
      {note ? <Txt size={12} tone="muted">{note}</Txt> : null}
    </View>
  );
}
