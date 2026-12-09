import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Button, Card, Choice, DateField, ErrorCard, Line, Loading, Row, Txt } from "@/ui/components";
import { SettingsShell } from "@/ui/settings-shell";
import { Bars } from "@/ui/charts";
import { api } from "@/lib/api";
import { unwrap } from "@/lib/client";
import { dayKey, formatDate } from "@/lib/format";

const OPERATION = {
  extract: "Lettura", reextract: "Rielaborazione", key_test: "Prova della chiave", chat: "Chat",
  statement: "Estratto conto", categorize: "Categorie conti",
} as const;
const usd = (n: number) => `${n.toFixed(4).replace(".", ",")} USD`;
const int = (n: number) => n.toLocaleString("it-IT");

export default function Usage() {
  const router = useRouter();
  const today = dayKey(new Date());
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [groupBy, setGroupBy] = useState<"day" | "model">("day");
  const valid = from <= to;
  const usage = useQuery({
    queryKey: ["usage", from, to, groupBy],
    queryFn: () => unwrap(api.GET("/v1/usage", { params: { query: { from, to, groupBy } } })),
    enabled: valid,
  });
  const calls = useInfiniteQuery({
    queryKey: ["usage-calls"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      unwrap(
        api.GET("/v1/usage/calls", { params: { query: { cursor: pageParam, limit: 20 } } }),
      ),
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });

  return (
    <SettingsShell active="usage" onRefresh={() => Promise.all([usage.refetch(), calls.refetch()])}>
      <Card title="Periodo">
        <Row>
          <DateField label="Dal" value={from} onChange={setFrom} />
          <DateField label="Al" value={to} onChange={setTo} />
        </Row>
        {valid ? null : <Txt tone="danger">La data finale è prima di quella iniziale.</Txt>}
      </Card>
      {usage.data ? (
        <>
          <Card title="Totale">
            <Line title="Costo" value={usd(usage.data.totals.costUsd)} />
            <Line title="Chiamate" value={int(usage.data.totals.calls)} />
            <Line title="Token in ingresso" value={int(usage.data.totals.inputTokens)} />
            <Line title="Token in uscita" value={int(usage.data.totals.outputTokens)} />
            {usage.data.totals.unpricedCalls ? (
              <Txt size={13} tone="warn">
                {int(usage.data.totals.unpricedCalls)} chiamate senza prezzo noto, escluse dal costo.
              </Txt>
            ) : null}
          </Card>
          <Card title="Andamento dei token">
            <Choice
              label="Raggruppa per" options={["day", "model"]} value={groupBy}
              labels={{ day: "Giorno", model: "Modello" }}
              onChange={(next) => next && setGroupBy(next)}
            />
            <Bars
              format={int}
              points={usage.data.series.map((s) => ({
                key: s.key,
                label: groupBy === "day" ? formatDate(`${s.key}T12:00:00Z`) : s.key,
                value: s.inputTokens + s.outputTokens,
                detail: `${int(s.calls)} chiamate · ${usd(s.costUsd)}`,
              }))}
            />
          </Card>
          <Card title="Per modello">
            {usage.data.byModel.map((m) => (
              <Line
                key={`${m.provider}/${m.model}`}
                title={m.model}
                detail={`${m.provider} · ${int(m.calls)} chiamate · ${int(m.inputTokens + m.outputTokens)} token`}
                value={usd(m.costUsd)}
              />
            ))}
            {usage.data.byModel.length ? null : <Txt tone="muted">Nessuna chiamata.</Txt>}
          </Card>
        </>
      ) : usage.isError ? (
        <ErrorCard error={usage.error} retry={usage.refetch} />
      ) : valid ? (
        <Loading />
      ) : null}
      <Card title="Ultime chiamate" hint="Di tutti i periodi.">
        {calls.data?.pages.flatMap((p) => p.items).map((c) => {
          const id = c.receiptId;
          return (
            <Line
              key={c.id}
              title={`${OPERATION[c.operation]}${c.merchantName ? ` · ${c.merchantName}` : ""}`}
              detail={[
                formatDate(c.createdAt),
                c.model,
                c.keySource === "user" ? "tua chiave" : "quota inclusa",
                c.totalTokens !== null && `${int(c.totalTokens)} token`,
                `${(c.latencyMs / 1000).toFixed(1).replace(".", ",")} s`,
                !c.success && `errore ${c.errorCode ?? ""}`,
              ]
                .filter(Boolean)
                .join(" · ")}
              value={c.costUsd === null ? "n/d" : usd(c.costUsd)}
              tone={c.success ? undefined : "danger"}
              onPress={
                id
                  ? () => router.push({ pathname: "/receipt/[id]", params: { id } })
                  : undefined
              }
            />
          );
        })}
        {calls.isPending ? <Loading /> : null}
        {calls.isError ? <ErrorCard error={calls.error} retry={calls.refetch} /> : null}
        {calls.hasNextPage ? (
          <Button
            kind="secondary" title="Mostra altre" busy={calls.isFetchingNextPage}
            onPress={() => void calls.fetchNextPage()}
          />
        ) : null}
      </Card>
    </SettingsShell>
  );
}
