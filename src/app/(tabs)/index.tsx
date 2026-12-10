import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import {
  Badge, Button, EmptyState, ErrorCard, Input, PageHeader, Screen, Section, Select, Skeleton, Spinner, Txt,
} from "@/ui/components";
import {
  AxisLine, categoryColor, ChartCard, Chip, ColumnChart, DashSection, DataRows, Donut, Gauge, Heatmap,
  HighlightCard, Hero, MultiLine, PeriodPicker, RankBars, Sankey, Scatter, SelectField, StackedBar,
  useDashboardLayout,
} from "@/ui/dash";
import { AnimatedNumber, BarList } from "@/ui/charts";
import { LineActions, type EntryEdit } from "@/ui/entry-editor";
import { Icon } from "@/ui/icons";
import { useTheme, type Theme } from "@/ui/theme";
import { tokens } from "@/ui/tokens";
import * as a from "@/lib/analytics";
import { api } from "@/lib/api";
import { unwrap } from "@/lib/client";
import { loadDataset } from "@/lib/dataset";
import { capitalize, CATEGORIES, dayKey, formatDate, percent, SOURCE_LABEL } from "@/lib/format";
import {
  formatCurrency as money, formatDayRange, formatNumber, formatPercentChange, formatPeriodKey, formatShare,
  formatShortDay,
} from "@/lib/shared/format";
import { forecastRange, type DailySpend, type RangeForecast } from "@/lib/shared/forecast";
import { dashboardView } from "@/lib/shared/view";
import { personalInflation, spendingFlow } from "@/lib/shared/insights";
import {
  formatComparison, priceChanges, priceHistory, savingsRanking, savingTips, storeComparison,
} from "@/lib/shared/product-insights";
import { CATEGORY_LABEL } from "@/ui/labels";

const WEEKDAYS = ["lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato", "domenica"];
const SLIDER_MONTHS = 12;

const day = (key: string) => formatDate(`${key}T12:00:00Z`);
const short = formatShortDay;
const monthShort = (month: string) => formatPeriodKey(month, "short");
const signed = (ratio: number) => `${ratio > 0 ? "+" : ""}${percent(ratio)}`;
const receipts = (n: number) => (n === 1 ? "1 scontrino" : `${n} scontrini`);
const monthEnd = (month: string) => a.addDays(`${a.addMonths(month, 1)}-01`, -1);

/** Dettaglio di un grafico (LineDrill): torna indietro, "N voci · totale" e le voci riga per riga. */
function LineDrill({
  lines, color, backLabel, onBack, edit,
}: { lines: a.Line[]; color: string; backLabel: string; onBack: () => void; edit: EntryEdit }) {
  const router = useRouter();
  const sorted = [...lines].sort((x, y) =>
    edit === "avoidability"
      ? y.amount - x.amount || y.day.localeCompare(x.day)
      : y.day.localeCompare(x.day) || x.receiptId.localeCompare(y.receiptId));
  const total = a.sum(sorted, (l) => l.amount);
  const label = (l: a.Line) =>
    l.kind === "item" ? l.label : l.kind === "rest" ? (l.amount < 0 ? "Sconti e arrotondamenti" : "Altre voci dello scontrino") : "Scontrino senza righe";
  return (
    <View style={{ gap: 12 }}>
      <Button variant="ghost" size="sm" icon="chevron-left" style={{ height: 44, alignSelf: "flex-start" }} onPress={onBack}>
        {backLabel}
      </Button>
      {sorted.length === 0 ? (
        <Txt size="sm" tone="muted" style={{ textAlign: "center", paddingVertical: 24 }}>Nessuna voce da mostrare.</Txt>
      ) : (
        <>
          <Txt size="sm" tone="muted" style={{ fontVariant: ["tabular-nums"] }}>
            {sorted.length === 1 ? "1 voce" : `${sorted.length} voci`} · {money(total)}
          </Txt>
          <BarList
            rows={sorted.map((l, i) => ({
              key: `${l.receiptId}-${l.item?.id ?? l.kind}-${i}`, label: label(l), value: l.amount, color,
              detail: [day(l.day), l.store === a.NO_STORE ? null : l.store].filter(Boolean).join(" · "),
              onPress: l.source === "bank" ? undefined : () => router.push({ pathname: "/receipt/[id]", params: { id: l.receiptId } }),
              action: <LineActions line={l} label={label(l)} edit={edit} />,
            }))}
          />
        </>
      )}
    </View>
  );
}

function Merchants({ lines, ranking, open, setOpen }: { lines: a.Line[]; ranking: string[]; open: string | null; setOpen: (k: string | null) => void }) {
  const t = useTheme();
  const shown = open ? lines.filter((l) => l.store === open) : [];
  if (open && shown.length) {
    return (
      <LineDrill
        lines={shown} edit="merchant" backLabel="Tutti gli esercenti" onBack={() => setOpen(null)}
        color={t.series[ranking.indexOf(open)] ?? t.mutedForeground}
      />
    );
  }
  const totals = a.totalsBy(lines, (l) => l.store);
  const total = a.sum(totals, (x) => x.total);
  // Solo i 6 negozi con più spesa hanno un colore proprio: gli altri restano neutri.
  const colors = new Map(ranking.slice(0, t.series.length).map((x, i) => [x, t.series[i]!]));
  return (
    <>
      <RankBars
        onPress={setOpen}
        rows={totals.map((x) => ({
          key: x.key, label: x.key, value: x.total, color: colors.get(x.key) ?? t.mutedForeground,
          detail: `${receipts(x.receipts)} · ${total > 0 ? Math.round((x.total / total) * 100) : 0}%`,
        }))}
      />
      <Txt size="xs" tone="muted">Scegli un esercente per vedere le sue voci e correggerne il nome.</Txt>
    </>
  );
}

function Categories({
  lines, open, setOpen,
}: { lines: a.Line[]; open: string | null; setOpen: (key: string | null) => void }) {
  const t = useTheme();
  if (open) {
    return (
      <LineDrill
        lines={lines.filter((l) => l.category === open)} edit="category" backLabel="Tutte le categorie"
        color={categoryColor(open, t)} onBack={() => setOpen(null)}
      />
    );
  }
  return (
    <Donut
      onPress={setOpen}
      hint="Scegli una categoria per vedere le sue voci, riga per riga."
      slices={a.totalsBy(lines, (l) => l.category).map((x) => ({
        key: x.key, label: CATEGORY_LABEL[x.key as keyof typeof CATEGORY_LABEL] ?? capitalize(x.key),
        value: x.total, color: categoryColor(x.key, t),
      }))}
    />
  );
}

const levelColors = (t: Theme): Record<a.Level, string> => ({ ...t.avoid, "non classificato": t.mutedForeground });
const LEVEL_OPACITY = (l: a.Level) => (l === "non classificato" ? 0.35 : 1);

function AvoidabilityOverview({ lines, open, setOpen }: { lines: a.Line[]; open: a.Level | null; setOpen: (l: a.Level | null) => void }) {
  const LEVEL_COLOR = levelColors(useTheme());
  const r = a.avoidability(lines);
  const total = a.sum(a.LEVELS, (l) => r.by[l]);
  if (open) {
    return (
      <LineDrill
        lines={lines.filter((l) => a.levelOf(l) === open)} edit="avoidability" color={LEVEL_COLOR[open]}
        backLabel="Tutti i livelli" onBack={() => setOpen(null)}
      />
    );
  }
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <Txt size="5xl" weight="semibold">{r.index === null ? "n/d" : r.index}</Txt>
        {r.index === null ? null : <Txt tone="muted" style={{ marginLeft: 4 }}>su 100</Txt>}
        <Txt tone="muted" size="sm">{money(r.avoidable)} evitabili nel periodo</Txt>
      </View>
      <StackedBar parts={a.LEVELS.map((l) => ({ value: r.by[l], color: LEVEL_COLOR[l], opacity: LEVEL_OPACITY(l) }))} />
      <View>
        {a.LEVELS.filter((l) => l !== "non classificato" || r.by[l] > 0).map((l) => (
          <Pressable
            key={l} accessibilityRole="button" onPress={() => setOpen(open === l ? null : l)}
            style={{ flexDirection: "row", gap: 8, alignItems: "center", minHeight: 36, paddingHorizontal: 4 }}
          >
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: LEVEL_COLOR[l], opacity: LEVEL_OPACITY(l) }} />
            <Txt size="sm" style={{ flex: 1 }}>{capitalize(l)}</Txt>
            <Txt size="sm">{money(r.by[l])}</Txt>
            <Txt size="xs" tone="muted" style={{ width: 48, textAlign: "right" }}>
              {total > 0 ? `${Math.round((r.by[l] / total) * 100)}%` : ""}
            </Txt>
          </Pressable>
        ))}
      </View>
      <Txt size="xs" tone="muted">Scegli un livello per vedere i suoi acquisti e cambiarne l'evitabilità.</Txt>
    </>
  );
}

function AvoidabilityByPeriod({
  lines, periodOf, label,
}: { lines: a.Line[]; periodOf: (l: a.Line) => string; label: (key: string) => string }) {
  const LEVEL_COLOR = levelColors(useTheme());
  const r = a.avoidability(lines);
  const groups = [...a.groupBy(lines, periodOf)].sort(([x], [y]) => x.localeCompare(y));
  return (
    <>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {a.LEVELS.filter((l) => l !== "non classificato" || r.by[l] > 0).map((l) => (
          <Chip key={l} color={LEVEL_COLOR[l]} opacity={LEVEL_OPACITY(l)} label={capitalize(l)} value={`${Math.round(r.by[l])} €`} />
        ))}
      </View>
      <ColumnChart
        dashedGrid
        points={groups.map(([key, group]) => {
          const x = a.avoidability(group);
          return {
            label: label(key), value: a.sum(a.LEVELS, (l) => x.by[l]),
            parts: a.LEVELS.map((l) => ({ value: x.by[l], color: LEVEL_COLOR[l], opacity: LEVEL_OPACITY(l) })),
          };
        })}
      />
      <Txt size={12} tone="muted">Scegli un colore o un segmento per vedere gli acquisti.</Txt>
    </>
  );
}

function Calendar({ lines, from, to }: { lines: a.Line[]; from: string; to: string }) {
  const daily = new Map(a.totalsBy(lines, (l) => l.day).map((x) => [x.key, x.total]));
  if (from > to || ![...daily.values()].some((v) => v > 0)) {
    return <Txt size="sm" tone="muted" style={{ textAlign: "center", paddingVertical: 24 }}>Nessun dato nel periodo.</Txt>;
  }
  return <Heatmap daily={daily} from={from} to={to} />;
}

type Product = ReturnType<typeof dashboardView>["products"][number];
type Purchase = ReturnType<typeof dashboardView>["purchases"][number];

const UNIT_SUFFIX: Record<string, string> = { pz: "/pz", kg: "/kg", l: "/l" };
const formatUnitPrice = (value: number, unit: string) => `${money(value)}${UNIT_SUFFIX[unit] ?? ""}`;
const formatGap = (gap: number) => formatShare(gap, gap < 10 ? 1 : 0);
const purchasesLabel = (n: number) => (n === 1 ? "1 acquisto" : `${n} acquisti`);
const RANKING_LIMIT = 10;
const SHOWN_GROUPS = 6;

/** Quadratino 10 r4 del colore del negozio + nome, barra h8 e prezzo; il più economico in verde con check 12. */
function PriceRow({
  name, color, width, barColor, price, best, nameWidth, swatch,
}: { name: string; color?: string; width: number; barColor: string; price: string; best: boolean; nameWidth: number; swatch: boolean; }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <View style={{ width: nameWidth, flexDirection: "row", alignItems: "center", gap: 6 }}>
        {swatch ? <View style={{ width: 10, height: 10, borderRadius: tokens.radius.sm, backgroundColor: color }} /> : null}
        <Txt size="xs" numberOfLines={1} style={{ flexShrink: 1 }}>{name}</Txt>
      </View>
      <View style={{ flex: 1, height: 8, borderRadius: tokens.radius.full, backgroundColor: t.muted, overflow: "hidden" }}>
        <View style={{ height: "100%", width: `${width}%`, borderRadius: tokens.radius.full, backgroundColor: barColor }} />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        {best ? <Icon name="check" size={12} color={t.saving} /> : null}
        <Txt size="xs" weight={best ? "semibold" : "normal"} style={{ fontVariant: ["tabular-nums"], color: best ? t.saving : undefined }}>{price}</Txt>
      </View>
    </View>
  );
}

function StoreComparisonBody({ products, colorOf }: { products: Product[]; colorOf: (s: string) => string }) {
  const t = useTheme();
  const [expanded, setExpanded] = useState(false);
  const rows = storeComparison(products);
  if (rows.length === 0) return none("Nessun prodotto con la stessa descrizione comprato in due negozi diversi. Negozi diversi scrivono lo stesso prodotto in modo diverso: il confronto funziona solo quando le descrizioni coincidono.");
  return (
    <View style={{ gap: 8 }}>
      <View style={{ gap: 16 }}>
        {(expanded ? rows : rows.slice(0, RANKING_LIMIT)).map(({ product, cheapest, gap }) => {
          const max = Math.max(...product.merchants.map((m: { averagePrice: number }) => m.averagePrice));
          return (
            <View key={product.key} style={{ gap: 6 }}>
              <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
                <Txt size="sm" weight="medium" numberOfLines={1} style={{ flexShrink: 1 }}>{product.label}</Txt>
                <Txt size="xs" weight="medium" style={{ color: t.saving }}>{formatGap(gap)} in meno</Txt>
              </View>
              {product.merchants.map((m: { merchant: string; averagePrice: number }) => (
                <PriceRow
                  key={m.merchant} name={m.merchant} swatch nameWidth={128} color={colorOf(m.merchant)}
                  width={(m.averagePrice / max) * 100} barColor={colorOf(m.merchant)}
                  price={formatUnitPrice(m.averagePrice, product.unit)} best={m.merchant === cheapest!.merchant}
                />
              ))}
            </View>
          );
        })}
      </View>
      {rows.length > RANKING_LIMIT ? (
        <Button variant="ghost" size="sm" style={{ height: 44, alignSelf: "flex-start" }} onPress={() => setExpanded(!expanded)}>
          {expanded ? "Mostra meno" : `Mostra tutti (${rows.length})`}
        </Button>
      ) : null}
    </View>
  );
}

function UnitPricesBody({ products }: { products: Product[] }) {
  const t = useTheme();
  const groups = formatComparison(products);
  if (groups.length === 0) return none('Servono almeno due prodotti dello stesso tipo con il formato scritto nella descrizione (es. "500G", "1L").');
  return (
    <View style={{ gap: 16 }}>
      {groups.slice(0, SHOWN_GROUPS).map((g) => {
        const max = g.products[g.products.length - 1]!.measuredPrice!.value;
        return (
          <View key={g.id} style={{ gap: 6 }}>
            <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
              <Txt size="sm" weight="medium" style={{ textTransform: "capitalize" }}>{g.type}</Txt>
              <Txt size="xs" weight="medium" style={{ color: t.saving }}>{formatGap(g.gap)} in meno</Txt>
            </View>
            {g.products.map((p: Product, i: number) => (
              <PriceRow
                key={p.key} name={p.label} swatch={false} nameWidth={160}
                width={(p.measuredPrice!.value / max) * 100} barColor={i === 0 ? t.saving : t.chart2}
                price={formatUnitPrice(p.measuredPrice!.value, g.unit)} best={i === 0}
              />
            ))}
          </View>
        );
      })}
    </View>
  );
}

function InflationBody({ products }: { products: Product[] }) {
  const t = useTheme();
  const inf = personalInflation(products);
  if (!inf) return none("Ricompra gli stessi prodotti in giorni diversi per misurare la tua inflazione.");
  const color = inf.rate > 0.05 ? t.increase : inf.rate < -0.05 ? t.saving : t.foreground;
  const movers = (title: string, items: { key: string; label: string; priceChange: number }[], up: boolean) =>
    items.length === 0 ? null : (
      <View style={{ gap: 8 }}>
        <Txt size="xs" weight="medium" tone="muted">{title}</Txt>
        {items.map((m) => (
          <View key={m.key} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Icon name={up ? "trending-up" : "trending-down"} size={16} color={up ? t.increase : t.saving} />
            <Txt size="sm" numberOfLines={1} style={{ flex: 1 }}>{m.label}</Txt>
            <Txt size="sm" weight="medium" style={{ color: up ? t.increase : t.saving, fontVariant: ["tabular-nums"] }}>{formatPercentChange(m.priceChange)}</Txt>
          </View>
        ))}
      </View>
    );
  return (
    <View style={{ gap: 16 }}>
      <View style={{ alignItems: "center" }}>
        <Gauge rate={inf.rate} />
        <AnimatedNumber
          value={inf.rate} format={formatPercentChange} size="4xl" weight="bold"
          style={{ marginTop: -40, color, fontVariant: ["tabular-nums"] }}
        />
        <Txt size="sm" tone="muted" style={{ textAlign: "center" }}>
          {Math.abs(inf.rate) < 0.05 ? "Prezzi stabili · " : ""}
          {inf.tracked === 1 ? "su 1 prodotto ricomprato" : `su ${inf.tracked} prodotti ricomprati`} · {inf.up} rincarati · {inf.down} scesi
        </Txt>
        {Math.abs(inf.impact) >= 0.01 ? (
          <Txt size="sm" style={{ textAlign: "center", marginTop: 4 }}>
            Ai prezzi di oggi la stessa spesa costerebbe {money(Math.abs(inf.impact))}{" "}
            <Txt size="sm" weight="medium" style={{ color: inf.impact > 0 ? t.increase : t.saving }}>{inf.impact > 0 ? "in più" : "in meno"}</Txt>
          </Txt>
        ) : null}
      </View>
      {movers("Rincari maggiori", inf.risers, true)}
      {movers("Ribassi maggiori", inf.fallers, false)}
    </View>
  );
}

function PriceHistory({ products, purchases, colorOf }: { products: Product[]; purchases: Purchase[]; colorOf: (store: string | null) => string }) {
  const [search, setSearch] = useState("");
  const [key, setKey] = useState<string | null>(null);
  // In cima i prodotti comprati in più giorni diversi.
  const candidates = products.filter((p) => p.days >= 2).sort((x, y) => y.days - x.days || y.totalSpent - x.totalSpent);
  if (candidates.length === 0) return none("Nessun prodotto comprato più di una volta nel periodo.");
  const needle = search.trim().toLowerCase();
  const matches = needle ? candidates.filter((p) => p.label.toLowerCase().includes(needle)) : candidates;
  const selected = candidates.find((p) => p.key === key && matches.includes(p)) ?? matches[0] ?? null;
  const points = selected ? priceHistory(purchases, selected.key, selected.unit) : [];
  const stores = [...new Set(points.map((p: { merchant: string | null }) => p.merchant ?? "Negozio sconosciuto"))] as string[];
  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 8 }}>
        <View style={{ gap: 4 }}>
          <Txt size="xs" tone="muted">Cerca un prodotto</Txt>
          <Input height={44} value={search} onChangeText={setSearch} accessibilityLabel="Cerca un prodotto" />
        </View>
        <View style={{ gap: 4 }}>
          <Txt size="xs" tone="muted">Prodotto</Txt>
          <Select
            look="background" accessibilityLabel="Prodotto" value={selected?.key ?? ""} disabled={matches.length === 0}
            options={matches.map((p) => ({ value: p.key, label: `${p.label} (${purchasesLabel(p.purchases)})` }))}
            onChange={setKey}
          />
        </View>
      </View>
      {!selected ? none("Nessun dato nel periodo.") : (
        <>
          <MultiLine
            label={`Andamento del prezzo di ${selected.label}`}
            formatPrice={(v) => formatUnitPrice(v, selected.unit)}
            series={stores.map((store) => ({
              name: store, color: colorOf(store === "Negozio sconosciuto" ? null : store),
              points: points.filter((p: { merchant: string | null }) => (p.merchant ?? "Negozio sconosciuto") === store)
                .map((p: { day: string; price: number }) => ({ day: p.day, value: p.price })),
            }))}
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 4 }}>
            {stores.map((store) => (
              <View key={store} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <View style={{ width: 10, height: 10, borderRadius: 4, backgroundColor: colorOf(store === "Negozio sconosciuto" ? null : store) }} />
                <Txt size="xs">{store}</Txt>
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  );
}


/** Confronto con un riferimento (media o mese scorso): valore medium, variazione xs con freccia e suggerimento. */
function Comparison({
  label, hint, reference, projected,
}: { label: string; hint: string; reference: number | null; projected: number }) {
  const t = useTheme();
  const change = reference && reference > 0 ? ((projected - reference) / reference) * 100 : null;
  const up = change !== null && change > 0;
  const arrow = change === null || Math.abs(change) < 0.05 ? null : up ? "trending-up" : "trending-down";
  const color = arrow ? (up ? t.increase : t.saving) : undefined;
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Txt size="xs" tone="muted">{label}</Txt>
      <Txt weight="medium">{reference === null ? "n/d" : money(reference)}</Txt>
      {change !== null ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4 }}>
          {arrow ? <Icon name={arrow} size={14} color={color!} /> : null}
          <Txt size="xs" weight="medium" style={{ color }}>
            {formatPercentChange(change)} <Txt size="xs" tone="muted">{hint}</Txt>
          </Txt>
        </View>
      ) : null}
    </View>
  );
}

const recurringList = (list: { merchant: string; amount: number }[]) =>
  list.map((x) => `${x.merchant} ${money(x.amount)}`).join(", ");

/** Una spesa per scontrino, come la dashboard del sito: serve a riconoscere le ricorrenti. */
const toSpends = (lines: a.Line[]): DailySpend[] =>
  a.totalsBy(lines, (l) => l.receiptId).map((r) => {
    const first = lines.find((l) => l.receiptId === r.key)!;
    return { day: first.day, amount: r.total, merchant: first.store === a.NO_STORE ? null : first.store };
  });

/** Previsione del periodo scelto (ForecastCard della web). */
function Forecast({
  f, filtered,
}: { f: RangeForecast; filtered: boolean }) {
  const { month } = f;
  const note =
    f.reliability === null || f.reliability === "good"
      ? null
      : f.historyMonths === 0
        ? "Nessuno storico dei mesi precedenti: la stima segue solo il ritmo di questo mese."
        : Number(f.today.slice(8)) < 10
          ? f.historyMonths < 2
            ? "Inizio mese e poco storico: la stima può cambiare molto."
            : "Inizio mese: la stima si basa soprattutto sui mesi passati."
          : f.historyMonths === 1
            ? "Basata su 1 solo mese di storico."
            : `Basata su ${f.historyMonths} mesi di storico.`;
  const range = formatDayRange(f.from, f.to);
  const progress =
    f.elapsedDays === 0
      ? `${range} · non ancora iniziato`
      : !f.hasProjection ? range : `${range} · giorno ${f.elapsedDays} di ${f.days}`;
  const averageLabel =
    f.averageMonths === 0 ? "Spesa media" : f.averageMonths === 1 ? "Spesa media (dall'ultimo mese)" : `Spesa media (ultimi ${f.averageMonths} mesi)`;
  const n = f.series.length;
  const actual = f.series.flatMap((p) => (p.actual === null ? [] : [p.actual]));
  const labelIdx = [...new Set([0, Math.round((n - 1) / 4), Math.round((n - 1) / 2), Math.round(((n - 1) * 3) / 4), n - 1])];
  return (
    <Section gap={16}>
      <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap" }}>
        <View style={{ flexShrink: 1 }}>
          <Txt weight="semibold">{f.hasProjection ? "Previsione del periodo" : "Spesa nel periodo"}</Txt>
          <Txt size="sm" tone="muted">{progress}</Txt>
        </View>
        {note ? <Badge variant="secondary" icon="info" label="Stima indicativa" /> : null}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16 }}>
        <View style={{ width: "47%", flexGrow: 1 }}>
          <Txt size="sm" tone="muted">{f.hasProjection ? "Speso finora" : "Speso nel periodo"}</Txt>
          <Txt size="2xl" weight="semibold">{money(f.spent)}</Txt>
        </View>
        {f.hasProjection ? (
          <View style={{ width: "47%", flexGrow: 1 }}>
            <Txt size="sm" tone="muted">Previsti a fine periodo</Txt>
            <Txt size="2xl" weight="semibold">{note ? "≈ " : ""}{money(f.projected)}</Txt>
          </View>
        ) : null}
        <View style={{ width: "47%", flexGrow: 1 }}>
          <Comparison label={averageLabel} hint="rispetto alla media del periodo" reference={f.averageTotal} projected={f.projected} />
        </View>
        {f.previousMonthTotal !== null ? (
          <View style={{ width: "47%", flexGrow: 1 }}>
            <Comparison label="Mese scorso" hint="rispetto al mese scorso" reference={f.previousMonthTotal} projected={f.projected} />
          </View>
        ) : null}
      </View>
      <AxisLine
        label={`Spesa cumulata del periodo: speso ${money(f.spent)}, previsti ${money(f.projected)}`}
        actual={actual} steps={n} projected={f.projected} average={f.averageTotal}
        showProjection={f.hasProjection}
        path={f.series.flatMap((p, i) => (p.projected === null ? [] : [[i, p.projected] as [number, number]]))}
        xLabels={labelIdx.map((i) => [i, short(f.series[i]!.day)] as [number, string])}
        dayLabels={f.series.map((p) => short(p.day))}
      />
      <View style={{ gap: 4 }}>
        {note ? <Txt size="xs" tone="muted">{note}</Txt> : null}
        {month ? (
          <Txt size="xs" tone="muted">
            Ritmo usato per i giorni che mancano a fine mese: {money(month.dailyRate)} al giorno ({Math.round(month.currentWeight * 100)}% dal ritmo di questo mese, il resto dalla media dei mesi passati).
          </Txt>
        ) : null}
        {month && month.pendingRecurring.length > 0 ? (
          <Txt size="xs" tone="muted">Spese ricorrenti non ancora arrivate, incluse nella previsione: {recurringList(month.pendingRecurring)}</Txt>
        ) : null}
        {f.futureDailyRate !== null ? (
          <Txt size="xs" tone="muted">
            {f.futureMonths === 1 ? "Mese successivo" : `${f.futureMonths} mesi successivi`}: {money(f.futureDailyRate)} al giorno, media dei mesi passati.
          </Txt>
        ) : null}
        {f.recurring.length > 0 ? (
          <Txt size="xs" tone="muted">Spese ricorrenti contate ogni mese: {recurringList(f.recurring)}</Txt>
        ) : null}
        {filtered ? <Txt size="xs" tone="muted">Calcolata sui filtri di negozio e categoria attivi.</Txt> : null}
      </View>
    </Section>
  );
}


/** Testo di un consiglio, come `tipText` della web. */
function tipText(tip: ReturnType<typeof savingTips>[number]): string {
  switch (tip.kind) {
    case "store":
      return `${tip.product} costa il ${formatGap(tip.gap)} in meno da ${tip.cheaper} che da ${tip.pricier}.`;
    case "format": {
      const type = tip.type.charAt(0).toUpperCase() + tip.type.slice(1);
      const text = `${type}: ${tip.cheaper} costa il ${formatGap(tip.gap)} in meno al ${tip.unit === "kg" ? "kg" : tip.unit === "l" ? "litro" : "pezzo"} di ${tip.pricier}.`;
      return tip.cheaper.toLowerCase().startsWith(tip.type) ? text.slice(type.length + 2) : text;
    }
    case "increase":
      return `${tip.product} è rincarato del ${formatPercentChange(tip.change).replace("+", "")} dal ${formatDate(`${tip.since}T12:00:00Z`)}.`;
    case "best-price":
      return `${tip.product}: pagandolo sempre ${money(tip.price)}${UNIT_SUFFIX[tip.unit] ?? ""}${tip.merchant ? ` (${tip.merchant})` : ""} avresti risparmiato ${money(tip.saving)}.`;
  }
}

/** Skeleton della dashboard (DashboardSkeleton): due blocchi h-80, tre h-24 in griglia, due h-64. */
function DashboardSkeleton() {
  const xl = tokens.radius.xl;
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Caricamento delle statistiche…" style={{ gap: 16 }}>
      <Skeleton height={320} radius={xl} />
      <Skeleton height={320} radius={xl} />
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <Skeleton width="48%" height={96} radius={xl} style={{ flex: 1 }} />
          <Skeleton width="48%" height={96} radius={xl} style={{ flex: 1 }} />
        </View>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <Skeleton width="48%" height={96} radius={xl} style={{ flex: 1 }} />
          <View style={{ flex: 1 }} />
        </View>
      </View>
      <Skeleton height={256} radius={xl} />
      <Skeleton height={256} radius={xl} />
    </View>
  );
}

const none = (text: string) => (
  <Txt size="sm" tone="muted" style={{ textAlign: "center", paddingVertical: 24 }}>{text}</Txt>
);

export default function Dashboard() {
  const router = useRouter();
  const t = useTheme();
  const today = dayKey(new Date());
  const thisMonth = today.slice(0, 7);
  const months = useMemo(
    () => Array.from({ length: SLIDER_MONTHS }, (_, i) => a.addMonths(thisMonth, i + 1 - SLIDER_MONTHS)),
    [thisMonth],
  );
  const [range, setRange] = useState({ from: `${thisMonth}-01`, to: monthEnd(thisMonth) });
  const [filters, setFilters] = useState<a.Filters>({ store: null, category: null });
  const [drill, setDrill] = useState<string | null>(null);
  const [avoidOpen, setAvoidOpen] = useState<a.Level | null>(null);
  const [merchOpen, setMerchOpen] = useState<string | null>(null);
  const { from, to } = range;
  const valid = from <= to;
  const yearly = valid && a.daysBetween(from, to).length > 731;

  const data = useQuery({
    queryKey: ["dataset", from, to],
    queryFn: ({ signal }) => loadDataset(from, to, signal),
    enabled: valid,
    placeholderData: keepPreviousData,
  });
  const allLines = useMemo(() => (data.data ? a.buildLines(data.data) : []), [data.data]);
  const lines = useMemo(() => a.filterLines(allLines, filters), [allLines, filters]);
  const products = useMemo(() => a.buildProducts(lines), [lines]);
  // Calcoli della web (shared/view): riepilogo, momenti, prodotti e consigli del periodo.
  const view = useMemo(
    () =>
      data.data
        ? dashboardView(
            data.data as never,
            { ...(filters.store ? { store: filters.store } : {}), ...(filters.category ? { category: filters.category } : {}) },
            yearly ? "year" : "month",
          )
        : null,
    [data.data, filters, yearly],
  );
  const histFrom = `${a.addMonths(thisMonth, -6)}-01`;
  const history = useQuery({
    queryKey: ["dataset", histFrom, today],
    queryFn: ({ signal }) => loadDataset(histFrom, today, signal),
  });
  // Come il sito: il colore di un negozio segue la sua spesa nel periodo e nello storico, senza filtri.
  const storeRanking = useMemo(() => {
    const spend = new Map<string, number>();
    for (const r of [...(data.data?.receipts ?? []), ...(history.data?.receipts ?? [])]) {
      const name = r.merchantName?.trim();
      if (name) spend.set(name, (spend.get(name) ?? 0) + (r.total ?? 0));
    }
    return [...spend].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).map(([n]) => n);
  }, [data.data, history.data]);
  const stores = useMemo(() => a.totalsBy(allLines, (l) => l.store).slice(0, 30).map((s) => s.key), [allLines]);
  const forecast = useMemo(
    () =>
      history.data
        ? forecastRange(
            toSpends(lines),
            toSpends(a.filterLines(a.buildLines(history.data), filters)),
            { from, to },
            today,
          )
        : null,
    [history.data, lines, filters, from, to, today],
  );
  const total = a.summary(lines);
  const filtered = Boolean(filters.store || filters.category);
  const storeColor = (s: string) => { const i = storeRanking.indexOf(s); return i >= 0 && i < t.series.length ? t.series[i]! : t.mutedForeground; };

  // Giorni già trascorsi: dall'inizio del periodo a oggi o alla sua fine.
  const spanTo = to < today ? to : today;
  const days = valid && from <= spanTo ? a.daysBetween(from, spanTo) : [];
  const daily = new Map(a.totalsBy(lines, (l) => l.day).map((x) => [x.key, x.total]));
  const weekly = days.length > 62;
  const series: number[] = [];
  const seriesLabels: string[] = [];
  days.forEach((d) => {
    const amount = daily.get(d) ?? 0;
    if (weekly && series.length && a.weekday(d) !== 0) series[series.length - 1]! += amount;
    else {
      series.push(amount);
      seriesLabels.push(weekly ? `Settimana dal ${short(d)}` : short(d));
    }
  });

  const periodOf = (l: a.Line) => l.day.slice(0, yearly ? 4 : 7);
  const periodKeys: string[] = [];
  if (valid) {
    for (let k = from.slice(0, yearly ? 4 : 7); k <= to.slice(0, yearly ? 4 : 7); k = yearly ? String(Number(k) + 1) : a.addMonths(k, 1)) periodKeys.push(k);
  }
  const byPeriod = new Map(a.totalsBy(lines, periodOf).map((x) => [x.key, x]));
  const periodRows = periodKeys.map((k) => ({
    key: k, label: yearly ? k : monthShort(k), title: formatPeriodKey(k), value: byPeriod.get(k)?.total ?? 0, n: byPeriod.get(k)?.receipts ?? 0,
  }));

  const h = view?.highlights;
  const highlights = h
    ? [
        h.biggest && {
          icon: "crown" as const, label: "Lo scontrino più alto", value: money(h.biggest.amount), tone: t.series4,
          detail: [h.biggest.merchant, formatDate(h.biggest.date)].filter(Boolean).join(" · "),
          onPress: h.biggest.receiptId.startsWith("bank:") ? undefined : () => router.push({ pathname: "/receipt/[id]", params: { id: h.biggest!.receiptId } }),
        },
        h.favorite && {
          icon: "store" as const, label: "Il tuo negozio", value: h.favorite.merchant, tone: t.series1,
          detail: h.favorite.visits === 1 ? "1 visita" : `${h.favorite.visits} visite`,
        },
        h.topDay && { icon: "flame" as const, label: "Il giorno più caro", value: short(h.topDay.day), detail: money(h.topDay.amount), tone: t.series2 },
        h.topWeekday && {
          icon: "calendar-heart" as const, label: "Il giorno in cui spendi di più", value: WEEKDAYS[h.topWeekday.weekday]!,
          detail: `${formatShare(h.topWeekday.share)} della spesa`, tone: t.series5,
        },
        h.mostBought && { icon: "repeat" as const, label: "Il più comprato", value: h.mostBought.label, detail: `${h.mostBought.purchases} volte`, tone: t.series6 },
      ].filter((x): x is NonNullable<typeof x> => Boolean(x))
    : [];

  const losing = (view?.products ?? []).filter((p: { potentialSaving: number }) => p.potentialSaving >= 0.01);
  const savingTotal = losing.reduce((s: number, p: { potentialSaving: number }) => s + p.potentialSaving, 0);
  const productSpend = (view?.products ?? []).reduce((s: number, p: { totalSpent: number }) => s + p.totalSpent, 0);
  const tips = view ? savingTips(view.products) : [];

  const pstats: Product[] = view?.products ?? [];
  const flow = view ? spendingFlow(view.lines, { otherStores: "Altri negozi", noStore: "Senza negozio" }) : { nodes: [], links: [] };
  const nodeName = (n: { kind: string; name: string; category?: string }) =>
    n.kind === "category" && n.category ? CATEGORY_LABEL[n.category as keyof typeof CATEGORY_LABEL] ?? n.name : n.name;
  const bySource = view?.summary.bySource ?? [];
  const inflation = personalInflation(pstats);
  const ranking = savingsRanking(pstats);
  const comparison = storeComparison(pstats);
  const changes = priceChanges(pstats);
  const unitGroups = formatComparison(pstats);
  // Prezzi al pezzo e al kg non stanno sullo stesso asse: solo l'unità più comune.
  const recurring = pstats.filter((p) => p.purchases >= 2);
  const freqUnit = recurring.filter((p) => p.unit === "kg").length > recurring.length / 2 ? "kg" : "pz";
  const freq = recurring.filter((p) => p.unit === freqUnit).map((p) => ({
    x: p.purchases, y: p.averagePrice, size: p.totalSpent, label: p.label, color: categoryColor(p.category, t),
  }));
  const layout = useDashboardLayout();
  const avoid = a.avoidability(lines);
  const avoidTotal = a.sum(a.LEVELS, (l) => avoid.by[l]);
  const spendDays = [...daily].filter(([, v]) => v > 0).sort((x, y) => x[0].localeCompare(y[0]));
  // Solo con il periodo vuoto: distingue "nessuno scontrino in assoluto" da "nessuno nel periodo".
  const allTime = useQuery({
    queryKey: ["stats-all-time"],
    queryFn: () => unwrap(api.GET("/v1/stats", { params: { query: { granularity: "year" } } })),
    enabled: valid && Boolean(data.data) && allLines.length === 0,
  });
  const AddReceipt = (
    <Button brand icon="plus" style={{ height: 44 }} onPress={() => router.push("/add")}>Aggiungi scontrino</Button>
  );
  const clearFilters = () => setFilters({ store: null, category: null });

  return (
    <Screen onRefresh={() => data.refetch()}>
      <PageHeader title="Dashboard" description="Dove vanno i tuoi soldi." />
      <View style={{ gap: 32 }}>
        <View style={{ gap: 12 }}>
          <PeriodPicker months={months} from={from} to={to} onChange={(f, e) => setRange({ from: f, to: e })} />
          {(data.isFetching && data.isPlaceholderData) || layout.customized ? (
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            {data.isFetching && data.isPlaceholderData ? (
              <View accessibilityRole="progressbar" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Spinner size={16} color={t.mutedForeground} />
                <Txt size="sm" tone="muted">Caricamento delle statistiche…</Txt>
              </View>
            ) : <View />}
            {layout.customized ? (
              <Button variant="ghost" size="sm" icon="rotate-ccw" style={{ height: 44 }} onPress={layout.reset}>
                Ripristina layout
              </Button>
            ) : null}
          </View>
          ) : null}
          <View style={{ gap: 12 }}>
            <SelectField
              look="card" label="Negozio" allLabel="Tutti i negozi" value={filters.store}
              options={(filters.store && !stores.includes(filters.store) ? [filters.store, ...stores] : stores).map((s) => ({ value: s, label: s }))}
              onChange={(store) => setFilters({ ...filters, store })}
            />
            <SelectField
              look="card" label="Categoria" allLabel="Tutte le categorie" value={filters.category}
              options={CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))}
              onChange={(category) => setFilters({ ...filters, category: category as a.Filters["category"] })}
            />
            <Button variant="ghost" icon="x" disabled={!filtered} style={{ height: 44 }} onPress={clearFilters}>
              Togli i filtri
            </Button>
          </View>
        </View>
      {!valid ? null : data.isError && !data.data ? (
        <ErrorCard error={data.error} retry={data.refetch} />
      ) : !data.data ? (
        <DashboardSkeleton />
      ) : (
        <>
          {data.data.truncated ? (
            <Txt size="sm" style={{ backgroundColor: t.muted, borderRadius: tokens.radius.lg, paddingHorizontal: 12, paddingVertical: 8 }}>
              Il periodo ha troppi scontrini: i grafici usano solo i 50.000 più recenti. Scegli un periodo più breve.
            </Txt>
          ) : null}
          {allLines.length === 0 && allTime.isPending ? (
            <Skeleton height={320} radius={tokens.radius.xl} />
          ) : allLines.length === 0 && allTime.data?.totals.nReceipts === 0 ? (
            <EmptyState
              icon="layout-dashboard" title="Aggiungi il tuo primo scontrino"
              description="Fotografa uno scontrino, carica un file o inseriscilo a mano: qui vedrai dove vanno i tuoi soldi."
              action={AddReceipt}
            />
          ) : allLines.length === 0 ? (
            <EmptyState
              icon="layout-dashboard" title="Nessuna spesa nel periodo"
              description="Scegli un altro periodo oppure aggiungi uno scontrino." action={AddReceipt}
            />
          ) : total.count === 0 ? (
            <EmptyState
              icon="funnel" title="Nessuno scontrino con questi filtri"
              description="Nel periodo scelto non ci sono spese per questo negozio o categoria."
              action={<Button variant="outline" style={{ height: 44 }} onPress={clearFilters}>Togli i filtri</Button>}
            />
          ) : (
            <>
              <DashSection key={`sparkles-${layout.version}`} icon="sparkles" title="In sintesi" description="Come sta andando il mese e quanto potresti risparmiare.">
                <Hero
                  total={view?.summary.totals.total ?? total.total}
                  subtitle={`${days.length ? formatDayRange(days[0]!, days.at(-1)!) : ""} · ${daily.size === 1 ? "1 giorno di spesa" : `${daily.size} giorni di spesa`}`}
                  series={series}
                  labels={seriesLabels}
                  items={[
                    { icon: "receipt-text", label: "Scontrini", value: total.count, format: (v) => formatNumber(Math.round(v), 0) },
                    { icon: "receipt", label: "Scontrino medio", value: total.average, format: money },
                    ...(days.length ? [{ icon: "calendar-days" as const, label: "Al giorno", value: total.total / days.length, format: money }] : []),
                  ]}
                />
                {highlights.length ? (
                  <ScrollView
                    horizontal showsHorizontalScrollIndicator={false} overScrollMode="never" decelerationRate="fast"
                    style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 12, paddingHorizontal: 16, paddingBottom: 8 }}
                  >
                    {highlights.map((p, i) => <HighlightCard key={p.label} index={i} {...p} />)}
                  </ScrollView>
                ) : null}
                {forecast ? (
                  <Forecast f={forecast} filtered={filtered} />
                ) : history.isError ? (
                  <Section gap={8} style={{ alignItems: "flex-start" }}>
                    <Txt weight="semibold">Previsione del periodo</Txt>
                    <Txt size="sm" tone="muted">Previsione non disponibile.</Txt>
                    <Button variant="outline" style={{ height: 44 }} onPress={() => void history.refetch()}>Riprova</Button>
                  </Section>
                ) : (
                  <Skeleton height={320} radius={tokens.radius.xl} />
                )}
                <Section gap={8}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Icon name="piggy-bank" size={20} color={t.saving} />
                    <Txt weight="semibold">Risparmio potenziale</Txt>
                  </View>
                  <Txt size="sm" tone="muted">Se avessi pagato ogni prodotto sempre al miglior prezzo registrato nel periodo.</Txt>
                  {losing.length === 0 ? (
                    <Txt size="sm" tone="muted" style={{ marginTop: 8 }}>Nessuna differenza di prezzo: servono prodotti comprati più volte.</Txt>
                  ) : (
                    <>
                      <Txt size="3xl" weight="semibold" style={{ marginTop: 8, color: t.saving }}>{money(Math.round(savingTotal * 100) / 100)}</Txt>
                      <Txt size="sm" tone="muted">
                        {losing.length === 1 ? "su 1 prodotto" : `su ${losing.length} prodotti`} · {formatShare(productSpend > 0 ? (savingTotal / productSpend) * 100 : 0, 1)} della spesa per prodotti
                      </Txt>
                    </>
                  )}
                </Section>
                <Section gap={12}>
                  <View>
                    <Txt weight="semibold">Consigli di risparmio</Txt>
                    <Txt size="sm" tone="muted">Generati dai tuoi scontrini, dal più conveniente.</Txt>
                  </View>
                  {tips.length === 0 ? (
                    <Txt size="sm" tone="muted">Ancora nessun consiglio: servono prodotti comprati più volte o in negozi diversi.</Txt>
                  ) : (
                    <View style={{ gap: 8 }}>
                      {tips.map((tip, i) => (
                        <View key={i} style={{ flexDirection: "row", gap: 8 }}>
                          <View style={{ marginTop: 2 }}>
                            <Icon name={tip.kind === "increase" ? "trending-up" : "lightbulb"} size={16} color={tip.kind === "increase" ? t.increase : t.saving} />
                          </View>
                          <Txt size="sm" style={{ flex: 1 }}>{tipText(tip)}</Txt>
                        </View>
                      ))}
                    </View>
                  )}
                </Section>
              </DashSection>

              <DashSection key={`chart-${layout.version}`} icon="chart" title="Andamento generale" description="Dove vanno i soldi nel periodo scelto: mesi, categorie, negozi.">
                <ChartCard
                  title={yearly ? "Spesa per anno" : "Spesa per mese"} description="Totale speso in ogni periodo."
                  table={<DataRows rows={[[yearly ? "Anno" : "Mese", "Importo", "Scontrini"], ...periodRows.map((r) => [r.title, money(r.value), formatNumber(r.n, 0)])]} />}
                >
                  <ColumnChart points={periodRows} />
                </ChartCard>
                <ChartCard
                  title="Per categoria"
                  description={drill ? `Voci in ${CATEGORY_LABEL[drill as keyof typeof CATEGORY_LABEL] ?? capitalize(drill)}` : "Come si divide la spesa del periodo."}
                  table={<DataRows rows={[["Categoria", "Importo", "Scontrini", "Quota"], ...a.totalsBy(lines, (l) => l.category).map((x) => [CATEGORY_LABEL[x.key as keyof typeof CATEGORY_LABEL] ?? capitalize(x.key), money(x.total), formatNumber(x.receipts, 0), formatShare(total.total > 0 ? (x.total / total.total) * 100 : 0, 1)])]} />}
                >
                  <Categories lines={lines} open={drill} setOpen={setDrill} />
                </ChartCard>
                <ChartCard title="Esercenti principali" description={merchOpen ? `Voci da ${merchOpen}` : "Gli esercenti dove hai speso di più."}>
                  <Merchants lines={lines} ranking={storeRanking} open={merchOpen} setOpen={setMerchOpen} />
                </ChartCard>
                <ChartCard
                  title="Flusso della spesa" description="Da quale negozio a quale categoria vanno i tuoi soldi."
                  table={flow.links.length > 0 ? (
                    <DataRows rows={[["Da", "A", "Importo"], ...[...flow.links].sort((x, y) => y.value - x.value).map((l) => [
                      nodeName(flow.nodes[l.source]!), nodeName(flow.nodes[l.target]!), money(l.value),
                    ])]} />
                  ) : undefined}
                >
                  {flow.nodes.some((n) => n.kind === "store") && flow.links.length > 0 ? (
                    <Sankey
                      flow={flow} categoryLabel={(c) => CATEGORY_LABEL[c as keyof typeof CATEGORY_LABEL] ?? capitalize(c)}
                      colorOf={(n) =>
                        n.kind === "category" ? categoryColor(n.category ?? "", t)
                          : n.store === "Altri negozi" || n.store === "Senza negozio" ? t.mutedForeground : storeColor(n.store ?? "")}
                    />
                  ) : none("Servono almeno un negozio e una categoria con spese.")}
                </ChartCard>
                <ChartCard
                  title="Calendario della spesa" description="Ogni casella è un giorno: più è intensa, più hai speso."
                  table={spendDays.length ? <DataRows rows={[["Giorno", "Importo"], ...spendDays.map(([d, v]) => [short(d), money(v)])]} /> : undefined}
                >
                  <Calendar lines={lines} from={from} to={spanTo >= from ? spanTo : to} />
                </ChartCard>
                <ChartCard title="Per sorgente" description="Come sono stati inseriti gli scontrini.">
                  {bySource.length === 0 ? none("Nessun dato nel periodo.") : (
                    <BarList
                      rows={bySource.map((x: { source: string; total: number; nReceipts: number }) => ({
                        key: x.source, label: SOURCE_LABEL[x.source as keyof typeof SOURCE_LABEL] ?? x.source, value: x.total, color: t.chart2,
                        detail: `${receipts(x.nReceipts)} · ${formatShare(total.total > 0 ? (x.total / total.total) * 100 : 0)}`,
                      }))}
                    />
                  )}
                </ChartCard>
              </DashSection>

              <DashSection key={`scale-${layout.version}`} icon="scale" title="Spesa evitabile" description="Quanto di ciò che compri è essenziale, utile o superfluo, secondo la lettura degli scontrini.">
                <ChartCard
                  title="Indice di evitabilità"
                  description={avoidOpen ? `Acquisti «${capitalize(avoidOpen)}» nel periodo` : "Quota della spesa che si poteva evitare: il superfluo conta per intero, l'utile per metà."}
                  table={<DataRows rows={[["Livello", "Importo", "Quota"], ...a.LEVELS.map((l) => [capitalize(l), money(avoid.by[l]), formatShare(avoidTotal > 0 ? (avoid.by[l] / avoidTotal) * 100 : 0, 0)])]} />}
                >
                  <AvoidabilityOverview lines={lines} open={avoidOpen} setOpen={setAvoidOpen} />
                </ChartCard>
                <ChartCard
                  title={yearly ? "Evitabilità per anno" : "Evitabilità per mese"} description="Spesa di ogni periodo divisa per livello di evitabilità."
                  table={<DataRows rows={[[yearly ? "Anno" : "Mese", ...a.LEVELS.map(capitalize)], ...periodKeys.map((k) => {
                    const by = a.avoidability(lines.filter((l) => periodOf(l) === k)).by;
                    return [yearly ? k : formatPeriodKey(k), ...a.LEVELS.map((l) => money(by[l]))];
                  })]} />}
                >
                  <AvoidabilityByPeriod lines={lines} periodOf={periodOf} label={(k) => (yearly ? k : monthShort(k))} />
                </ChartCard>
              </DashSection>

              <DashSection key={`package-${layout.version}`} icon="package" title="Prodotto per prodotto" description="Dalle righe degli scontrini: quali prodotti pesano di più e dove li paghi meno.">
                <ChartCard
                  title="La tua inflazione" description="Quanto sono cambiati i prezzi dei prodotti che compri più volte, pesati su quanto spendi."
                  table={inflation ? <DataRows rows={[["Prodotto", "Variazione"], ...[...inflation.risers, ...inflation.fallers].map((m: { label: string; priceChange: number }) => [m.label, formatPercentChange(m.priceChange)])]} /> : undefined}
                >
                  <InflationBody products={pstats} />
                </ChartCard>
                <ChartCard
                  title="Dove finiscono i soldi" description="I prodotti su cui hai speso di più nel periodo."
                  table={pstats.length ? <DataRows rows={[["Prodotto", "Importo", "Scontrini", "Prezzo"], ...pstats.map((p) => [p.label, money(p.totalSpent), formatNumber(p.purchases, 0), formatUnitPrice(p.averagePrice, p.unit)])]} /> : undefined}
                >
                  {pstats.length === 0 ? none("Nessuna riga prodotto nel periodo: gli scontrini letti dall'AI o inseriti con le righe compaiono qui.") : (
                    <BarList
                      rows={pstats.map((p) => ({
                        key: p.key, label: p.label, value: p.totalSpent, color: categoryColor(p.category, t),
                        detail: `${CATEGORY_LABEL[p.category as keyof typeof CATEGORY_LABEL] ?? p.category} · ${purchasesLabel(p.purchases)} · ${formatUnitPrice(p.averagePrice, p.unit)}`,
                      }))}
                    />
                  )}
                </ChartCard>
                <ChartCard
                  title="Dove perdi di più" description="Differenza tra quanto hai pagato e il miglior prezzo registrato per lo stesso prodotto."
                  table={ranking.length ? <DataRows rows={[["Prodotto", "Risparmio potenziale", "Prezzo", "Negozio"], ...ranking.map((p) => [p.label, money(p.potentialSaving), formatUnitPrice(p.bestPrice, p.unit), p.bestMerchant ?? "Negozio sconosciuto"])]} /> : undefined}
                >
                  {ranking.length === 0 ? none("Nessuna differenza di prezzo: servono prodotti comprati più volte.") : (
                    <BarList
                      rows={ranking.map((p) => ({
                        key: p.key, label: p.label, value: p.potentialSaving, color: t.saving, valueColor: t.saving,
                        detail: `miglior prezzo ${formatUnitPrice(p.bestPrice, p.unit)}${p.bestMerchant ? ` (${p.bestMerchant})` : ""}`,
                      }))}
                    />
                  )}
                </ChartCard>
                <ChartCard
                  title="Stesso prodotto, negozi diversi" description="Prezzo medio per negozio; in verde il più economico."
                  table={comparison.length ? <DataRows rows={[["Prodotto", "Negozio", "Prezzo"], ...comparison.flatMap((r) => r.product.merchants.map((m: { merchant: string; averagePrice: number }) => [r.product.label, m.merchant, formatUnitPrice(m.averagePrice, r.product.unit)]))]} /> : undefined}
                >
                  <StoreComparisonBody products={pstats} colorOf={storeColor} />
                </ChartCard>
                <ChartCard
                  title="Rincari e ribassi" description="Variazione del prezzo tra il primo e l'ultimo acquisto nel periodo."
                  table={changes.length ? <DataRows rows={[["Prodotto", "Variazione", "Prezzo"], ...changes.map((p) => [p.label, formatPercentChange(p.priceChange), `${formatUnitPrice(p.firstPrice, p.unit)} → ${formatUnitPrice(p.lastPrice, p.unit)}`])]} /> : undefined}
                >
                  {changes.length === 0 ? none("Nessun prodotto comprato in giorni diversi con un prezzo cambiato.") : (
                    <BarList
                      rows={changes.map((p) => {
                        const up = p.priceChange > 0;
                        return {
                          key: p.key, label: p.label, value: p.priceChange, valueLabel: formatPercentChange(p.priceChange),
                          color: up ? t.increase : t.saving, valueColor: up ? t.increase : t.saving,
                          detail: `${formatUnitPrice(p.firstPrice, p.unit)} il ${day(p.firstDay)} → ${formatUnitPrice(p.lastPrice, p.unit)} il ${day(p.lastDay)}`,
                        };
                      })}
                    />
                  )}
                </ChartCard>
                <ChartCard title="Andamento del prezzo" description="Il prezzo pagato a ogni acquisto, per negozio.">
                  <PriceHistory
                    products={pstats} purchases={view?.purchases ?? []}
                    colorOf={(s) => (s === null ? t.mutedForeground : storeColor(s))}
                  />
                </ChartCard>
                <ChartCard
                  title="Prezzo al kg e al litro"
                  description="Formati e marche dello stesso tipo di prodotto (stessa prima parola) confrontati sul prezzo al kg o al litro."
                  table={unitGroups.length ? <DataRows rows={[["Prodotto", "Prezzo"], ...unitGroups.flatMap((g) => g.products.map((p: Product) => [p.label, formatUnitPrice(p.measuredPrice!.value, g.unit)]))]} /> : undefined}
                >
                  <UnitPricesBody products={pstats} />
                </ChartCard>
                <ChartCard
                  title="Acquisti frequenti"
                  description="Quante volte compri un prodotto e quanto lo paghi in media: in alto a destra quelli su cui conviene concentrarsi. La dimensione è la spesa totale."
                  table={freq.length ? <DataRows rows={[["Prodotto", "Acquisti", "Prezzo medio", "Spesa totale"], ...[...freq].sort((x, y) => y.size - x.size).map((p) => [p.label, formatNumber(p.x, 0), formatUnitPrice(p.y, freqUnit), money(p.size)])]} /> : undefined}
                >
                  {freq.length === 0 ? none("Nessun prodotto comprato più di una volta nel periodo.") : (
                    <Scatter points={freq} formatPrice={(v) => formatUnitPrice(v, freqUnit)} />
                  )}
                </ChartCard>
              </DashSection>
            </>
          )}
        </>
      )}
      </View>
    </Screen>
  );
}
