import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { Linking, Pressable, ScrollView, View } from "react-native";
import { ChartCard } from "@/ui/dash";
import { AccountSankey } from "@/ui/flow";
import { Dialog, DialogActions } from "@/ui/dialog";
import { toast } from "@/ui/toast";
import { Badge } from "@/ui/components";
import { ACCOUNT_KIND_LABEL, CATEGORY_LABEL } from "@/ui/labels";
import { useTheme } from "@/ui/theme";
import { tokens } from "@/ui/tokens";
import {
  Button, Card, DataTable, DateField, Details, EmptyState, ErrorState, ErrorText, Field, PageHeader,
  Screen, Select, Skeleton, Txt,
} from "@/ui/components";
import { api, type Schemas } from "@/lib/api";
import {
  accountFlows, guessKind, OUTCOME_LABEL, type BankAccountKind, type Reconciliation,
} from "@/lib/bank";
import { unwrap } from "@/lib/client";
import { ApiError, errorMessage } from "@/lib/errors";
import { capitalize, formatDate, money } from "@/lib/format";
import { LEGAL_URL } from "@/lib/legal";
import { clearShared, useShared } from "@/lib/share-intent";

/** Il corpo JSON passa da Vercel (max 4,5 MB): 3 MB di file diventano 4 MB in base64. */
const MAX_FILE_BYTES = 3 * 1024 * 1024;
const TYPES = [
  "text/*", "application/pdf", "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.oasis.opendocument.spreadsheet",
];
const KIND_OPTIONS = (["bank", "credit_card", "wallet"] as const).map((value) => ({
  value, label: ACCOUNT_KIND_LABEL[value],
}));
const day = (key: string) => formatDate(`${key}T12:00:00Z`);
const count = (n: number) => (n === 1 ? "1 movimento" : `${n} movimenti`);
const TABULAR = { fontVariant: ["tabular-nums" as const] };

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
      {/* Solo Android: file ricevuto dal menu Condividi (eccezione approvata, non esiste sulla web). */}
      {shared ? (
        <Card title="Estratto condiviso" hint="Tocca «Importa qui» sul conto giusto, o aggiungi prima il conto.">
          <View style={{ gap: 8 }}>
            {shared.map((f) => <Txt key={f.uri} size="sm">{f.name ?? "File"}</Txt>)}
            <Button variant="outline" style={{ height: 44 }} onPress={clearShared}>Annulla</Button>
          </View>
        </Card>
      ) : null}
      <Card
        title="Conti"
        description={
          <View style={{ gap: 4 }}>
            <Txt size="sm" tone="muted">
              Aggiungi ogni conto, carta o app di pagamento e carica i CSV dei movimenti. Puoi ricaricare un
              export sovrapposto: i movimenti già presenti non si duplicano.
            </Txt>
            <Txt size="sm" tone="muted">
              Formati: CSV, Excel (xlsx, xls), PDF, Markdown. I PDF li legge l&apos;IA: servono fino a un minuto
              e consumano la quota come uno scontrino.
            </Txt>
            <Txt size="sm" tone="muted">
              I PDF e le descrizioni dei movimenti da classificare vanno a un provider di IA e possono
              contenere dati di altre persone.{" "}
              <Txt
                size="sm" tone="muted" accessibilityRole="link" style={{ textDecorationLine: "underline" }}
                onPress={() => void Linking.openURL(`${LEGAL_URL}#uso`)}
              >
                Come usiamo l&apos;IA
              </Txt>
            </Txt>
          </View>
        }
      >
        <View style={{ gap: 16 }}>
          {accounts.isPending ? (
            <Skeleton height={96} />
          ) : accounts.isError ? (
            <ErrorState onRetry={() => void accounts.refetch()} />
          ) : accounts.data.items.length === 0 ? (
            <EmptyState
              icon="landmark"
              title="Nessun conto"
              description="Aggiungi un conto e carica il CSV dei movimenti esportato dalla banca."
            />
          ) : (
            <View>
              {accounts.data.items.map((account, i) => <Account key={account.id} account={account} first={i === 0} />)}
            </View>
          )}
          <NewAccount />
        </View>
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
  const [name, setName] = useState("");
  const [kind, setKind] = useState<BankAccountKind>("bank");
  const [kindTouched, setKindTouched] = useState(false);
  const refresh = useRefresh();
  const create = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/bank-accounts", { body: { name: name.trim(), kind } })),
    onSuccess: (account) => {
      toast.success(`Conto ${account.name} aggiunto`);
      setName("");
      setKind("bank");
      setKindTouched(false);
    },
    onSettled: refresh,
  });
  const error =
    create.error instanceof ApiError && create.error.code === "DUPLICATE"
      ? "Esiste già un conto con questo nome."
      : create.error
        ? errorMessage(create.error)
        : null;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ gap: 12 }}>
        <Field
          label="Nome del conto" value={name} maxLength={60} invalid={Boolean(error)}
          onChangeText={(value) => {
            setName(value);
            if (!kindTouched) setKind(guessKind(value));
          }}
        />
        <Field label="Tipo">
          {(c) => (
            <Select
              value={kind} options={KIND_OPTIONS} accessibilityLabel={c.accessibilityLabel}
              onChange={(next) => {
                setKind(next);
                setKindTouched(true);
              }}
            />
          )}
        </Field>
        <Button
          icon="plus" style={{ height: 44 }} disabled={create.isPending || !name.trim()}
          onPress={() => create.mutate()}
        >
          {create.isPending ? "Aggiunta…" : "Aggiungi conto"}
        </Button>
      </View>
      <Txt size="xs" tone="muted">
        Il nome compare nelle descrizioni degli altri conti (es. «Revolut», «PayPal»): aiuta a
        riconoscere ricariche e doppioni.
      </Txt>
      <ErrorText error={error} />
    </View>
  );
}

function Account({ account, first }: { account: Schemas["BankAccount"]; first: boolean }) {
  const t = useTheme();
  const refresh = useRefresh();
  const shared = useShared("statement");
  const [open, setOpen] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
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
      for (const asset of assets) {
        try {
          const file = new File(asset.uri);
          if ((asset.size ?? file.size ?? 0) > MAX_FILE_BYTES) {
            toast.error(`${asset.name}: file troppo grande (massimo 3 MB).`);
            continue;
          }
          const res = await unwrap(
            api.POST("/v1/bank-accounts/{id}/import", {
              params: { path: { id: account.id } },
              body: { fileName: asset.name, data: await file.base64() },
            }),
          );
          toast.success(
            `${account.name}: ${res.imported === 1 ? "1 movimento importato" : `${res.imported} movimenti importati`}` +
              (res.duplicates ? `, ${res.duplicates} già presenti` : ""),
            { description: res.inverted ? "Gli importi positivi sono stati letti come spese." : undefined },
          );
        } catch (err) {
          toast.error(`${asset.name}: ${errorMessage(err)}`);
        }
      }
      await refresh();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
  const remove = useMutation({
    mutationFn: () =>
      unwrap(api.DELETE("/v1/bank-accounts/{id}", { params: { path: { id: account.id } } })),
  });
  const onConfirm = async () => {
    setRemoveError(null);
    try {
      await remove.mutateAsync();
      setOpen(false);
      await refresh();
    } catch (err) {
      setRemoveError(errorMessage(err));
    }
  };
  return (
    <View
      style={{
        flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12,
        paddingVertical: 12, borderTopWidth: first ? 0 : 1, borderTopColor: t.border,
      }}
    >
      <View style={{ flexShrink: 1, minWidth: 0 }}>
        <Txt size="sm" weight="medium" numberOfLines={1}>{account.name}</Txt>
        <Txt size="sm" tone="muted">
          {ACCOUNT_KIND_LABEL[account.kind]} · {count(account.transactionCount)}
          {account.firstDate && account.lastDate
            ? ` · dal ${day(account.firstDate)} al ${day(account.lastDate)}`
            : ""}
        </Txt>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Button
          variant="outline" icon="upload" style={{ height: 44 }} disabled={upload.isPending}
          accessibilityLabel={`Carica estratto ${account.name}`} onPress={() => upload.mutate()}
        >
          {upload.isPending ? "Lettura…" : shared ? "Importa qui" : "Carica estratto"}
        </Button>
        <Button
          variant="ghost" size="icon" icon="trash" style={{ width: 44, height: 44 }}
          accessibilityLabel={`Elimina ${account.name}`}
          onPress={() => {
            setRemoveError(null);
            setOpen(true);
          }}
        />
      </View>
      <Dialog
        open={open} onClose={() => setOpen(false)} title={`Eliminare ${account.name}?`}
        description="Il conto e tutti i suoi movimenti verranno cancellati. Gli scontrini restano."
      >
        <ErrorText error={removeError} />
        <DialogActions
          kind="danger" confirm={remove.isPending ? "Eliminazione…" : "Elimina"} disabled={remove.isPending}
          onCancel={() => setOpen(false)} onConfirm={() => void onConfirm()}
        />
      </Dialog>
    </View>
  );
}

function Summary({ accounts }: { accounts: Schemas["BankAccount"][] }) {
  const t = useTheme();
  // Vuote = periodo di default del backend (ultimi 3 mesi).
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const refresh = useRefresh();
  const query = { ...(from ? { from } : {}), ...(to ? { to } : {}) };
  const rec = useQuery({
    queryKey: ["reconciliation", query],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/reconciliation", { signal, params: { query } })),
    placeholderData: keepPreviousData,
  });
  const categorize = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/bank-accounts/categorize")),
    onSuccess: (res) => {
      toast.success(
        res.categorized === 1 ? "1 descrizione classificata" : `${res.categorized} descrizioni classificate`,
      );
      return refresh();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
  const data = rec.data;
  const flows = data ? accountFlows(data) : [];
  const uncategorized = data
    ? new Set(
        data.transactions.filter((r) => r.amount < 0 && r.category === null).map((r) => r.description),
      ).size
    : 0;

  return (
    <Card
      title={
        <View style={{ gap: 12 }}>
          <View style={{ gap: 4 }}>
            <Txt
              weight="medium" accessibilityRole="header"
              style={{ lineHeight: 16 * tokens.leading.snug, color: t.cardForeground }}
            >
              Riconciliazione
            </Txt>
            <Txt size="sm" tone="muted">
              Ogni spesa contata una volta: giroconti tra i tuoi conti, saldo della carta e addebiti doppi sono
              esclusi; le spese con uno scontrino sono già nei tuoi scontrini. Le spese senza scontrino
              compaiono anche in dashboard, con fonte «Conto».
            </Txt>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            <DateField intrinsic label="Dal" value={from || data?.from || ""} onChange={setFrom} />
            <DateField intrinsic label="Al" value={to || data?.to || ""} onChange={setTo} />
          </View>
        </View>
      }
    >
      {!data ? (
        rec.isError ? <ErrorState onRetry={() => void rec.refetch()} /> : <Skeleton height={160} />
      ) : (
        <View style={{ gap: 24 }}>
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <Tile label="Spesa complessiva" value={data.totals.spending} hint="Scontrini + spese senza scontrino" />
              <Tile label="Scontrini" value={data.totals.receipts} />
            </View>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <Tile label="Spese senza scontrino" value={data.totals.uncovered} />
              <Tile
                label="Escluse"
                value={data.totals.transfers + data.totals.settlements + data.totals.duplicates}
                hint={`Giroconti ${money(data.totals.transfers)} · saldi carta ${money(data.totals.settlements)} · doppioni ${money(data.totals.duplicates)}`}
              />
            </View>
          </View>

          <ChartCard
            title="Come si spostano i soldi"
            description="Dalle entrate ai conti, tra un conto e l'altro (ricariche, saldo della carta) e infine alle spese. Tra due conti conta il saldo netto."
            table={
              flows.length ? (
                <DataTable
                  headers={["Da", "A", "Importo"]}
                  rows={flows.map((f) => ({ key: `${f.from}-${f.to}`, cells: [f.from, f.to, money(f.value)] }))}
                />
              ) : undefined
            }
          >
            <AccountSankey
              flows={flows} accounts={accounts.map((a) => a.name)} income="Entrate" spending="Spese"
            />
          </ChartCard>

          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <Txt size="sm" weight="semibold">Spese senza scontrino</Txt>
              {uncategorized ? (
                <Button
                  variant="outline" icon="sparkles" style={{ height: 44 }} disabled={categorize.isPending}
                  onPress={() => categorize.mutate()}
                >
                  {categorize.isPending
                    ? "Classificazione…"
                    : uncategorized === 1
                      ? "Classifica 1 spesa con l'IA"
                      : `Classifica ${uncategorized} spese con l'IA`}
                </Button>
              ) : null}
            </View>
            {data.transactions.some((r) => r.kind === "expense") ? (
              <Transactions key={`${data.from}-${data.to}`} rows={data.transactions.filter((r) => r.kind === "expense")} />
            ) : (
              <Txt size="sm" tone="muted">Nessuna spesa senza scontrino nel periodo.</Txt>
            )}
          </View>

          <Details
            summary={`Tutti i movimenti (${data.transactions.length})`}
            muted={false} weight="semibold" minHeight={0} gap={8}
          >
            <Transactions key={`${data.from}-${data.to}`} rows={data.transactions} showKind />
          </Details>
        </View>
      )}
    </Card>
  );
}

function Tile({ label, value, hint }: { label: string; value: number; hint?: string }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1, borderRadius: tokens.radius.xl, borderWidth: 1, borderColor: t.border, padding: 12 }}>
      <Txt size="sm" tone="muted">{label}</Txt>
      <Txt size="xl" weight="semibold" style={TABULAR}>{money(value)}</Txt>
      {hint ? <Txt size="xs" tone="muted">{hint}</Txt> : null}
    </View>
  );
}

type Row = Reconciliation["transactions"][number];

/** Tabella della web: text-sm, celle px-2 py-1.5, colonne larghe quanto il contenuto, scroll orizzontale. */
function Transactions({ rows, showKind = false }: { rows: Row[]; showKind?: boolean }) {
  const t = useTheme();
  const router = useRouter();
  const [outer, setOuter] = useState(0);
  const [widths, setWidths] = useState<number[]>([]);
  const measure = (i: number, w: number) =>
    setWidths((prev) => (w > (prev[i] ?? 0) ? Object.assign([...prev], { [i]: w }) : prev));
  const headers = ["Data", "Conto", "Descrizione", "Categoria", "Importo", ...(showKind ? ["Esito"] : [])];
  // Colonna descrizione (td senza nowrap): quanto resta dopo le altre, mai meno del min-content; così il testo va a capo.
  const descWidth = Math.max(widths[2] ?? 0, outer - widths.reduce((a, w, i) => (i === 2 ? a : a + (w ?? 0)), 0));
  const longest = (text: string) => text.split(/\s+/).reduce((a, w) => (w.length > a.length ? w : a), "");
  // `word`: parola più lunga della descrizione, come il min-content della colonna in una tabella auto.
  const cell = (i: number, head: boolean, content: ReactNode, word?: string) => (
    <View
      key={i} onLayout={i === 2 ? undefined : (e) => measure(i, e.nativeEvent.layout.width)}
      style={[
        { paddingHorizontal: 8, paddingVertical: head ? 8 : 6 },
        i === 2 ? (widths[2] ? { width: descWidth } : { flex: 1 }) : { minWidth: widths[i] },
      ]}
    >
      {word ? (
        <View pointerEvents="none" style={{ position: "absolute", width: 2000, flexDirection: "row", opacity: 0 }}>
          <Txt size="sm" weight={head ? "medium" : "normal"} onLayout={(e) => measure(2, e.nativeEvent.layout.width + 16)}>
            {word}
          </Txt>
        </View>
      ) : null}
      {typeof content === "string" ? (
        <Txt
          size="sm" weight={head ? "medium" : "normal"}
          style={i === 4 ? { textAlign: "right", ...(head ? null : TABULAR) } : undefined}
        >
          {content}
        </Txt>
      ) : content}
    </View>
  );
  return (
    <ScrollView
      horizontal showsHorizontalScrollIndicator={false} overScrollMode="never"
      onLayout={(e) => setOuter(e.nativeEvent.layout.width)}
    >
      <View style={{ minWidth: outer }}>
        <View style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: t.border }}>
          {headers.map((h, i) => cell(i, true, h, i === 2 ? h : undefined))}
        </View>
        {rows.map((r, n) => (
          <View
            key={r.id}
            style={{ flexDirection: "row", alignItems: "center", borderBottomWidth: n === rows.length - 1 ? 0 : 1, borderBottomColor: t.border }}
          >
            {cell(0, false, day(r.date))}
            {cell(1, false, r.accountName)}
            {cell(
              2, false,
              <Txt size="sm">
                {r.counterparty ? <Txt size="sm" weight="medium">{r.counterparty} · </Txt> : null}
                {r.description}
              </Txt>,
              longest(`${r.counterparty ?? ""} ${r.description}`),
            )}
            {cell(3, false, r.category ? (CATEGORY_LABEL[r.category as keyof typeof CATEGORY_LABEL] ?? capitalize(r.category)) : "")}
            {cell(4, false, money(r.amount))}
            {showKind
              ? cell(
                  5, false,
                  r.receiptId ? (
                    <Pressable
                      accessibilityRole="link"
                      onPress={() => router.push({ pathname: "/receipt/[id]", params: { id: r.receiptId! } })}
                    >
                      <Badge
                        variant="secondary"
                        label={OUTCOME_LABEL[r.kind] + (r.merchantName ? ` · ${r.merchantName}` : "")}
                      />
                    </Pressable>
                  ) : (
                    <Badge variant={r.kind === "expense" ? "default" : "outline"} label={OUTCOME_LABEL[r.kind]} />
                  ),
                )
              : null}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
