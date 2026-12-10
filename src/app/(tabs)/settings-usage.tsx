import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import Svg, { G, Path, Rect } from "react-native-svg";
import {
  Button, DataTable, Details, EmptyState, ErrorState, Field, Section, Select, Skeleton, Spinner, Txt,
} from "@/ui/components";
import { AXIS, ChartTooltip, GridLines, niceTicks, XAxisLabels, YAxisLabels } from "@/ui/charts";
import { Icon } from "@/ui/icons";
import { PROVIDER_LABEL } from "@/ui/labels";
import { SettingsShell } from "@/ui/settings-shell";
import { useTheme } from "@/ui/theme";
import { alpha, tokens } from "@/ui/tokens";
import { api, type Schemas } from "@/lib/api";
import { unwrap } from "@/lib/client";
import { ApiError, queueErrorMessage } from "@/lib/errors";
import {
  formatCompactNumber, formatDateTime, formatNumber, formatShortDay, formatTokens, formatUsd,
} from "@/lib/shared/format";
import { daysOfPeriod, isUsagePeriod, toUsageQuery, usagePeriods, type UsagePeriod } from "@/lib/shared/usage-period";

type UsageCall = Schemas["UsageCall"];
type Totals = Schemas["UsageTotals"];

const TABULAR = { fontVariant: ["tabular-nums"] } as const;
const MONO = { fontFamily: "monospace" } as const;
const PERIODS: Record<UsagePeriod, string> = {
  "this-month": "Questo mese", "30-days": "Ultimi 30 giorni", "90-days": "Ultimi 90 giorni", all: "Tutto",
};
const OPERATIONS: Record<UsageCall["operation"], string> = {
  extract: "Estrazione", reextract: "Rielaborazione", key_test: "Prova chiave", chat: "Chat",
  statement: "Estratto conto", categorize: "Categorie conti",
};
const KEY_SOURCE = { platform: "Pitock AI", user: "La tua chiave" } as const;
const providerName = (p: string) => (p in PROVIDER_LABEL ? PROVIDER_LABEL[p as keyof typeof PROVIDER_LABEL] : p);

/** Costo stimato: "n/d" se nessuna chiamata del periodo ha un prezzo noto. */
const usageCost = (x: Pick<Totals, "calls" | "costUsd" | "unpricedCalls">) =>
  x.calls > 0 && x.unpricedCalls >= x.calls ? "n/d" : formatUsd(x.costUsd);

function Title({ children }: { children: string }) {
  return <Txt weight="semibold" accessibilityRole="header">{children}</Txt>;
}

// ---------------------------------------------------------------- KPI

function Kpis({ totals }: { totals: Totals }) {
  const t = useTheme();
  const items = [
    ["Chiamate", formatNumber(totals.calls, 0)],
    ["Token in input", formatTokens(totals.inputTokens)],
    ["Token in output", formatTokens(totals.outputTokens)],
    ["Costo stimato", usageCost(totals)],
  ];
  const partial = totals.unpricedCalls > 0 && totals.unpricedCalls < totals.calls;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {items.map(([label, value]) => (
          <View
            key={label}
            style={{
              flexGrow: 1, flexBasis: "45%", minWidth: 0, backgroundColor: t.card, borderWidth: 1, borderColor: t.border,
              borderRadius: tokens.radius.xl, padding: 16,
            }}
          >
            <Txt size="sm" tone="muted">{label}</Txt>
            <Txt size="xl" weight="semibold" style={[TABULAR, { marginTop: 4 }]}>{value}</Txt>
          </View>
        ))}
      </View>
      {partial ? (
        <Txt size="xs" tone="muted">
          {totals.unpricedCalls === 1 ? "1 chiamata senza prezzo noto non è inclusa." : `${totals.unpricedCalls} chiamate senza prezzo noto non sono incluse.`}
        </Txt>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- grafico

const CHART_H = 256;
const LEGEND_H = 18;
const MARGIN = { top: 8, right: 8 };
const Y_WIDTH = 44;
const MAX_BAR = 28;

/** Barre impilate (input + output) per giorno: BarChart di recharts della web, h-64. */
function TokenChart({ data }: { data: { day: string; input: number; output: number }[] }) {
  const t = useTheme();
  const [w, setW] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const inputColor = t.chart2;
  const outputColor = t.chart1;
  const plot = { x: Y_WIDTH, y: MARGIN.top, width: Math.max(0, w - Y_WIDTH - MARGIN.right), height: CHART_H - LEGEND_H - AXIS.xHeight - MARGIN.top };
  const bottom = plot.y + plot.height;
  const max = Math.max(...data.map((d) => d.input + d.output), 0);
  const ticks = useMemo(() => niceTicks(max), [max]);
  const top = ticks[ticks.length - 1] || 1;
  const y = (v: number) => bottom - (v / top) * plot.height;
  const band = data.length ? plot.width / data.length : 0;
  const barW = Math.min(MAX_BAR, band * 0.8);
  const cx = (i: number) => plot.x + band * i + band / 2;

  // minTickGap 16, interval "preserveEnd": si parte dall'ultimo giorno e si va indietro.
  const labelW = Math.max(...data.map((d) => formatShortDay(d.day).length), 1) * 5.5;
  const step = band ? Math.max(1, Math.ceil((labelW + 16) / band)) : 1;
  const labels = data
    .map((d, i) => ({ x: cx(i), label: formatShortDay(d.day), i }))
    .filter(({ i }) => (data.length - 1 - i) % step === 0);

  const a = active !== null ? data[active] : undefined;
  return (
    <View>
      <Pressable
        accessible={false} style={{ height: CHART_H - LEGEND_H }}
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        onPress={(e) => {
          const i = Math.floor((e.nativeEvent.locationX - plot.x) / (band || 1));
          setActive(i < 0 || i >= data.length || i === active ? null : i);
        }}
      >
        <Svg width={w} height={CHART_H - LEGEND_H}>
          <GridLines ys={ticks.map(y)} x1={plot.x} x2={plot.x + plot.width} />
          {a ? <Rect x={plot.x + band * active!} y={plot.y} width={band} height={plot.height} fill={alpha(t.muted, 0.6)} /> : null}
          {data.map((d, i) => {
            const x = cx(i) - barW / 2;
            const hi = (d.input / top) * plot.height;
            const ho = (d.output / top) * plot.height;
            const r = Math.min(4, ho / 2, barW / 2);
            return (
              <G key={d.day}>
                {d.input > 0 ? <Rect x={x} y={bottom - hi} width={barW} height={hi} fill={inputColor} stroke={t.card} strokeWidth={1} /> : null}
                {d.output > 0 ? (
                  <Path
                    fill={outputColor} stroke={t.card} strokeWidth={1}
                    d={`M${x} ${bottom - hi} V${bottom - hi - ho + r} Q${x} ${bottom - hi - ho} ${x + r} ${bottom - hi - ho} H${x + barW - r} Q${x + barW} ${bottom - hi - ho} ${x + barW} ${bottom - hi - ho + r} V${bottom - hi} Z`}
                  />
                ) : null}
              </G>
            );
          })}
          <YAxisLabels ticks={ticks} y={y} format={formatCompactNumber} width={Y_WIDTH} />
          <XAxisLabels items={labels} top={bottom} axisLine x1={plot.x} x2={plot.x + plot.width} />
        </Svg>
        <ChartTooltip
          point={a ? { x: cx(active!), y: y(a.input + a.output) } : null} area={plot}
          label={a ? formatShortDay(a.day) : ""}
          items={a ? [
            { name: "Token in input", value: formatTokens(a.input), color: inputColor },
            { name: "Token in output", value: formatTokens(a.output), color: outputColor },
          ] : []}
        />
      </Pressable>
      <View style={{ height: LEGEND_H, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 10 }}>
        {([["Token in input", inputColor], ["Token in output", outputColor]] as const).map(([name, color]) => (
          <View key={name} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <View style={{ width: 14, height: 10.5, backgroundColor: color }} />
            <Txt size={12} style={{ lineHeight: 18, color }}>{name}</Txt>
          </View>
        ))}
      </View>
    </View>
  );
}

function UsageChart({ series, days }: { series: Schemas["UsageSummary"]["series"]; days: string[] | null }) {
  const data = useMemo(() => {
    const byDay = new Map(series.map((p) => [p.key, p]));
    return (days ?? series.map((p) => p.key)).map((day) => ({
      day, input: byDay.get(day)?.inputTokens ?? 0, output: byDay.get(day)?.outputTokens ?? 0,
    }));
  }, [series, days]);
  return (
    <Section gap={12}>
      <View>
        <Title>Token per giorno</Title>
        <Txt size="sm" tone="muted">Token in input e in output di ogni giorno del periodo.</Txt>
      </View>
      {series.length === 0 ? (
        <Txt size="sm" tone="muted" style={{ paddingVertical: 40, textAlign: "center" }}>Nessuna chiamata nel periodo.</Txt>
      ) : (
        <>
          <TokenChart data={data} />
          <Details summary="Dati del grafico">
            <ScrollView nestedScrollEnabled overScrollMode="never" style={{ maxHeight: 256 }}>
              <DataTable
                headers={["Giorno", "Token in input", "Token in output"]}
                rows={data.filter((r) => r.input + r.output > 0).map((r) => ({
                  key: r.day, cells: [formatShortDay(r.day), formatTokens(r.input), formatTokens(r.output)],
                }))}
              />
            </ScrollView>
          </Details>
        </>
      )}
    </Section>
  );
}

// ---------------------------------------------------------------- per modello

function ByModel({ rows }: { rows: Schemas["UsageSummary"]["byModel"] }) {
  const t = useTheme();
  return (
    <Section gap={12}>
      <Title>Per modello</Title>
      {rows.length === 0 ? (
        <Txt size="sm" tone="muted">Nessun modello usato nel periodo.</Txt>
      ) : (
        <View style={{ gap: 8 }}>
          {rows.map((row) => (
            <View key={`${row.provider}/${row.model}`} style={{ borderWidth: 1, borderColor: t.border, borderRadius: tokens.radius.lg, padding: 12 }}>
              <Txt size="xs" style={MONO}>{row.model}</Txt>
              <Txt size="xs" tone="muted">{providerName(row.provider)}</Txt>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
                {([
                  ["Chiamate", formatNumber(row.calls, 0)],
                  ["Token", formatTokens(row.inputTokens + row.outputTokens)],
                  ["Costo stimato", usageCost(row)],
                ] as const).map(([label, value]) => (
                  <View key={label} style={{ flex: 1 }}>
                    <Txt size="xs" tone="muted">{label}</Txt>
                    <Txt size="sm" style={TABULAR}>{value}</Txt>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </View>
      )}
    </Section>
  );
}

// ---------------------------------------------------------------- ultime chiamate

function Result({ call }: { call: UsageCall }) {
  const t = useTheme();
  const ok = t.scheme === "dark" ? tokens.palette.emerald400 : tokens.palette.emerald700;
  if (call.success) {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon name="circle-check" size={16} color={ok} />
        <Txt size="sm">Riuscita</Txt>
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}>
      <View style={{ marginTop: 2 }}><Icon name="circle-x" size={16} color={t.destructive} /></View>
      <View>
        <Txt size="sm">Errore</Txt>
        {call.errorCode ? <Txt size="xs" tone="muted">{queueErrorMessage(call.errorCode)}</Txt> : null}
      </View>
    </View>
  );
}

function CallCard({ call }: { call: UsageCall }) {
  const t = useTheme();
  const router = useRouter();
  const [labelW, setLabelW] = useState(0);
  const label = (text: string, center?: boolean) => (
    <View style={{ minWidth: labelW, alignSelf: center ? "center" : "flex-start" }}>
      <Txt size="sm" tone="muted" onLayout={(e) => setLabelW((w) => Math.max(w, e.nativeEvent.layout.width))}>{text}</Txt>
    </View>
  );
  const row = { flexDirection: "row", gap: 12 } as const;
  return (
    <View style={{ gap: 8, borderWidth: 1, borderColor: t.border, borderRadius: tokens.radius.lg, padding: 12 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <Txt size="sm" weight="medium">{OPERATIONS[call.operation]}</Txt>
        <Result call={call} />
      </View>
      <View style={{ gap: 4 }}>
        <View style={row}>{label("Data")}<Txt size="sm" style={{ flex: 1 }}>{formatDateTime(call.createdAt)}</Txt></View>
        <View style={row}>
          {label("Scontrino", true)}
          {call.receiptId ? (
            <Pressable
              accessibilityRole="link" accessibilityLabel={`Apri lo scontrino ${call.merchantName ?? "Scontrino"}`}
              onPress={() => router.push({ pathname: "/receipt/[id]", params: { id: call.receiptId! } })}
              style={{ minHeight: 44, justifyContent: "center", flex: 1 }}
            >
              <Txt size="sm" tone="primary">{call.merchantName ?? "Scontrino"}</Txt>
            </Pressable>
          ) : (
            <Txt size="sm" tone="muted" style={{ alignSelf: "center" }}>—</Txt>
          )}
        </View>
        <View style={row}>
          {label("Modello")}
          <View style={{ flex: 1 }}>
            <Txt size="xs" style={MONO}>{call.model}</Txt>
            <Txt size="xs" tone="muted">{`${providerName(call.provider)} · ${KEY_SOURCE[call.keySource]}`}</Txt>
          </View>
        </View>
        <View style={row}>
          {label("Token")}
          <Txt size="sm" style={[TABULAR, { flex: 1 }]}>{call.totalTokens === null ? "n/d" : formatTokens(call.totalTokens)}</Txt>
        </View>
      </View>
    </View>
  );
}

function RecentCalls({ calls }: { calls: ReturnType<typeof useUsageCalls> }) {
  const items = calls.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Section gap={12}>
      <Title>Ultime chiamate</Title>
      {calls.isPending ? (
        <View accessibilityRole="progressbar" accessibilityLabel="Caricamento…" style={{ gap: 8 }}>
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} height={40} />)}
        </View>
      ) : calls.isError && items.length === 0 ? (
        <ErrorState description="Non è stato possibile caricare le ultime chiamate." onRetry={() => void calls.refetch()} />
      ) : items.length === 0 ? (
        <Txt size="sm" tone="muted">Nessuna chiamata registrata.</Txt>
      ) : (
        <>
          <View style={{ gap: 8 }}>{items.map((c) => <CallCard key={c.id} call={c} />)}</View>
          {calls.isFetchNextPageError ? (
            <Txt size="sm" tone="danger" accessibilityRole="alert">Non è stato possibile caricare altre chiamate.</Txt>
          ) : null}
          {calls.hasNextPage ? (
            <Button variant="outline" style={{ height: 44, alignSelf: "center" }} disabled={calls.isFetchingNextPage} onPress={() => void calls.fetchNextPage()}>
              {calls.isFetchingNextPage ? "Caricamento…" : "Carica altre"}
            </Button>
          ) : null}
        </>
      )}
    </Section>
  );
}

function useUsageCalls() {
  return useInfiniteQuery({
    queryKey: ["usage", "calls"],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      unwrap(api.GET("/v1/usage/calls", { params: { query: { limit: 20, ...(pageParam ? { cursor: pageParam } : {}) } }, signal })),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

// ---------------------------------------------------------------- pagina

export default function Usage() {
  const t = useTheme();
  const [period, setPeriod] = useState<UsagePeriod>("this-month");
  // Le date si calcolano al cambio di periodo, non a ogni render.
  const { query, days } = useMemo(() => ({ query: toUsageQuery(period), days: daysOfPeriod(period) as string[] | null }), [period]);
  const usage = useQuery({
    queryKey: ["usage", query],
    queryFn: ({ signal }) => unwrap(api.GET("/v1/usage", { params: { query: query as { from: string; groupBy: "day" } }, signal })),
    placeholderData: keepPreviousData,
  });
  const calls = useUsageCalls();
  return (
    <SettingsShell active="usage" onRefresh={() => Promise.all([usage.refetch(), calls.refetch()])}>
      <View style={{ gap: 24 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", columnGap: 12, rowGap: 12 }}>
          <Field label="Periodo" style={{ width: "100%" }}>
            {(control) => (
              <Select
                {...control} value={period} options={usagePeriods.map((v) => ({ value: v, label: PERIODS[v] }))}
                onChange={(v) => isUsagePeriod(v) && setPeriod(v)}
              />
            )}
          </Field>
          <View accessibilityLiveRegion="polite" style={{ height: 44, flexDirection: "row", alignItems: "center", gap: 8 }}>
            {usage.isFetching && usage.isPlaceholderData ? (
              <>
                <Spinner size={16} color={t.mutedForeground} />
                <Txt size="sm" tone="muted">Caricamento del consumo…</Txt>
              </>
            ) : null}
          </View>
        </View>
        {usage.isPending ? (
          <View accessibilityRole="progressbar" accessibilityLabel="Caricamento del consumo…" style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
              {[0, 1, 2, 3].map((i) => <Skeleton key={i} height={80} radius={tokens.radius.xl} style={{ flexGrow: 1, flexBasis: "45%", width: undefined }} />)}
            </View>
            <Skeleton height={288} radius={tokens.radius.xl} />
          </View>
        ) : usage.isError ? (
          <ErrorState
            description={usage.error instanceof ApiError ? usage.error.message : "Non è stato possibile caricare il consumo."}
            onRetry={() => void usage.refetch()}
          />
        ) : (
          <>
            <Kpis totals={usage.data.totals} />
            {usage.data.totals.calls === 0 ? (
              <EmptyState
                icon="chart-column" title="Nessun consumo nel periodo"
                description="Le chiamate ai modelli compaiono qui quando carichi uno scontrino o provi la configurazione."
              />
            ) : (
              <>
                <UsageChart series={usage.data.series} days={days} />
                <ByModel rows={usage.data.byModel} />
              </>
            )}
          </>
        )}
        <RecentCalls calls={calls} />
      </View>
    </SettingsShell>
  );
}
