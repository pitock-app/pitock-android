import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import {
  Button, Choice, DateField, EmptyState, ErrorCard, Field, Line, Loading, PageHeader, Row,
  Screen, Txt,
} from "@/ui/components";
import {
  AxisLine, MultiLine, categoryColor, ChartCard, Chip, ColumnChart, DashSection, DataRows, Donut, Heatmap,
  HighlightCard, Hero, RangeSlider, RankBars, Sankey, Scatter, SelectField, StackedBar, WeekdayColumns,
} from "@/ui/dash";
import { Bars, LineChart } from "@/ui/charts";
import { EntryEditor, type EntryEdit } from "@/ui/entry-editor";
import { useTheme, type Theme } from "@/ui/theme";
import * as a from "@/lib/analytics";
import { loadDataset } from "@/lib/dataset";
import {
  capitalize, CATEGORIES, dayKey, formatDate, money, percent, SOURCE_LABEL,
} from "@/lib/format";
import { Card } from "@/ui/components";
import { formatDayRange, formatPercentChange } from "@/lib/shared/format";
import { forecastRange, type DailySpend, type RangeForecast } from "@/lib/shared/forecast";

const MONTHS = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const MONTHS_LONG = [
  "Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre",
  "Ottobre", "Novembre", "Dicembre",
];
const WEEKDAYS = [
  "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica",
];
const SLIDER_MONTHS = 12;

const day = (key: string) => formatDate(`${key}T12:00:00Z`);
const short = (key: string) => `${Number(key.slice(8))} ${MONTHS[Number(key.slice(5, 7)) - 1]}`;
const monthShort = (month: string) =>
  `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(2, 4)}`;
const signed = (ratio: number) => `${ratio > 0 ? "+" : ""}${percent(ratio)}`;
const receipts = (n: number) => (n === 1 ? "1 scontrino" : `${n} scontrini`);
const monthEnd = (month: string) => a.addDays(`${a.addMonths(month, 1)}-01`, -1);
const toPoints = (totals: a.Total[], label = (key: string) => key) =>
  totals.map((t) => ({ key: t.key, label: label(t.key), value: t.total, receipts: t.receipts }));

function Lines({ lines, edit }: { lines: a.Line[]; edit: EntryEdit }) {
  const router = useRouter();
  const [limit, setLimit] = useState(20);
  const [open, setOpen] = useState<string | null>(null);
  const sorted = [...lines].sort((x, y) => y.amount - x.amount);
  return (
    <>
      <Txt size={13} tone="muted">Tocca una voce per correggerla o eliminarla.</Txt>
      {sorted.slice(0, limit).map((l, i) => {
        const key = `${l.receiptId}-${l.item?.id ?? l.kind}-${i}`;
        return (
          <View key={key}>
            <Line
              title={l.label}
              detail={`${l.store} · ${day(l.day)}`}
              value={money(l.amount)}
              onPress={() => setOpen(open === key ? null : key)}
            />
            {open === key ? (
              <EntryEditor
                line={l} edit={edit}
                onOpen={() =>
                  router.push({ pathname: "/receipt/[id]", params: { id: l.receiptId } })
                }
              />
            ) : null}
          </View>
        );
      })}
      {sorted.length > limit ? (
        <Button
          kind="secondary" title={`Mostra altre (${sorted.length - limit})`}
          onPress={() => setLimit(limit + 50)}
        />
      ) : null}
      {sorted.length ? null : <Txt tone="muted">Nessuna voce da mostrare.</Txt>}
    </>
  );
}

function Merchants({ lines, ranking }: { lines: a.Line[]; ranking: string[] }) {
  const t = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const shown = open ? lines.filter((l) => l.store === open) : [];
  if (open && shown.length) {
    return (
      <>
        <Txt bold>{open}</Txt>
        <Button kind="secondary" title="Tutti gli esercenti" onPress={() => setOpen(null)} />
        <Lines lines={shown} edit="merchant" />
      </>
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
          key: x.key, label: x.key, value: x.total, color: colors.get(x.key) ?? t.muted,
          detail: `${receipts(x.receipts)} · ${total > 0 ? Math.round((x.total / total) * 100) : 0}%`,
        }))}
      />
      <Txt size={12} tone="muted">Scegli un esercente per vedere le sue voci e correggerne il nome.</Txt>
    </>
  );
}

function Categories({ lines }: { lines: a.Line[] }) {
  const t = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  if (open) {
    return (
      <>
        <Txt bold>{capitalize(open)}</Txt>
        <Button kind="secondary" title="Tutte le categorie" onPress={() => setOpen(null)} />
        <Lines lines={lines.filter((l) => l.category === open)} edit="category" />
      </>
    );
  }
  return (
    <Donut
      onPress={setOpen}
      hint="Scegli una categoria per vedere le sue voci, riga per riga."
      slices={a.totalsBy(lines, (l) => l.category).map((x) => ({
        key: x.key, label: capitalize(x.key), value: x.total, color: categoryColor(x.key, t),
      }))}
    />
  );
}

const levelColors = (t: Theme): Record<a.Level, string> => ({ ...t.avoid, "non classificato": "#475569" });
const LEVEL_OPACITY = (l: a.Level) => (l === "non classificato" ? 0.35 : 1);

function AvoidabilityOverview({ lines }: { lines: a.Line[] }) {
  const LEVEL_COLOR = levelColors(useTheme());
  const [open, setOpen] = useState<a.Level | null>(null);
  const r = a.avoidability(lines);
  const total = a.sum(a.LEVELS, (l) => r.by[l]);
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <Txt bold size={48}>{r.index === null ? "n/d" : r.index}</Txt>
        {r.index === null ? null : <Txt size={18} tone="muted">su 100</Txt>}
        <Txt tone="muted" size={14}>{money(r.avoidable)} evitabili nel periodo</Txt>
      </View>
      <StackedBar parts={a.LEVELS.map((l) => ({ value: r.by[l], color: LEVEL_COLOR[l], opacity: LEVEL_OPACITY(l) }))} />
      <View>
        {a.LEVELS.filter((l) => l !== "non classificato" || r.by[l] > 0).map((l) => (
          <Pressable
            key={l} accessibilityRole="button" onPress={() => setOpen(open === l ? null : l)}
            style={{ flexDirection: "row", gap: 8, alignItems: "center", minHeight: 40, paddingHorizontal: 4 }}
          >
            <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: LEVEL_COLOR[l], opacity: LEVEL_OPACITY(l) }} />
            <Txt style={{ flex: 1 }}>{capitalize(l)}</Txt>
            <Txt>{money(r.by[l])}</Txt>
            <Txt size={12} tone="muted" style={{ width: 48, textAlign: "right" }}>
              {total > 0 ? `${Math.round((r.by[l] / total) * 100)}%` : ""}
            </Txt>
          </Pressable>
        ))}
      </View>
      <Txt size={12} tone="muted">Scegli un livello per vedere i suoi acquisti e cambiarne l'evitabilità.</Txt>
      {open ? (
        <>
          <Txt bold>Acquisti «{open}» nel periodo</Txt>
          <Lines lines={lines.filter((l) => a.levelOf(l) === open)} edit="avoidability" />
        </>
      ) : null}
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
  if (from > to) return <Txt tone="muted">Nessun dato nel periodo.</Txt>;
  const totals = new Map(a.totalsBy(lines, (l) => l.day).map((x) => [x.key, x.total]));
  const all = a.daysBetween(from, to);
  // Oltre sei settimane si mostra solo l'ultimo tratto: la griglia resta leggibile.
  const days = all.slice(-42);
  return (
    <>
      <Heatmap days={days} totals={totals} weekday0={a.weekday(days[0]!)} />
      <Txt size={14}>Media per giorno della settimana</Txt>
      <WeekdayColumns values={a.weekdayAverages(lines, from, to)} />
    </>
  );
}

function PriceHistory({ products, storeColor }: { products: a.Product[]; storeColor: (store: string) => string }) {
  const [search, setSearch] = useState("");
  const [key, setKey] = useState<string | null>(null);
  // Come sul sito: in cima i prodotti comprati in più giorni diversi.
  const repeated = products
    .filter((p) => new Set(p.purchases.map((q) => q.day)).size >= 2)
    .sort((x, y) => new Set(y.purchases.map((q) => q.day)).size - new Set(x.purchases.map((q) => q.day)).size || y.spent - x.spent);
  if (!repeated.length) return <Txt tone="muted">Nessun prodotto comprato in giorni diversi nel periodo.</Txt>;
  const needle = search.trim().toLowerCase();
  const found = needle ? repeated.filter((p) => p.name.toLowerCase().includes(needle)) : repeated;
  const product = found.find((p) => p.key === key) ?? found[0];
  const stores = product ? [...new Set(product.purchases.map((p) => p.store))] : [];
  return (
    <>
      <Field label="Cerca un prodotto" value={search} onChangeText={setSearch} />
      <SelectField
        label="Prodotto" allLabel="" noAll value={product?.key ?? ""} onChange={setKey}
        options={found.map((p) => ({ value: p.key, label: `${p.name} (${p.purchases.length} acquisti)` }))}
      />
      {product ? (
        <>
          <MultiLine
            label={`Andamento del prezzo di ${product.name}`}
            series={stores.map((store) => ({
              name: store, color: storeColor(store),
              points: product.purchases.filter((p) => p.store === store).map((p) => ({ day: p.day, value: p.price })),
            }))}
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            {stores.map((store) => (
              <View key={store} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: storeColor(store) }} />
                <Txt size={12}>{store}</Txt>
              </View>
            ))}
          </View>
        </>
      ) : (
        <Txt tone="muted">Nessun prodotto trovato.</Txt>
      )}
    </>
  );
}

const Pill = ({ text }: { text: string }) => {
  const t = useTheme();
  return (
    <View style={{ borderRadius: 999, backgroundColor: t.soft, paddingHorizontal: 10, paddingVertical: 4 }}>
      <Txt size={12} tone="muted">ⓘ {text}</Txt>
    </View>
  );
};

function Delta({ reference, projected, hint }: { reference: number | null; projected: number; hint: string }) {
  const change = reference && reference > 0 ? ((projected - reference) / reference) * 100 : null;
  if (change === null) return null;
  const up = change > 0;
  return (
    <View style={{ flexDirection: "row", gap: 4, flexWrap: "wrap" }}>
      <Txt size={12} bold tone={Math.abs(change) < 0.05 ? "text" : up ? "danger" : "good"}>
        {Math.abs(change) < 0.05 ? "" : up ? "↗ " : "↘ "}{formatPercentChange(change)}
      </Txt>
      <Txt size={12} tone="muted">{hint}</Txt>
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

/** Previsione del periodo scelto: stesso codice e stessa grafica della dashboard del sito. */
function Forecast({
  f, filtered,
}: { f: RangeForecast; filtered: boolean }) {
  const t = useTheme();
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
    <View style={{ backgroundColor: t.card, borderColor: t.border, borderWidth: 1, borderRadius: 14, padding: 16, gap: 14 }}>
      <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start", flexWrap: "wrap" }}>
        <View style={{ flex: 1, minWidth: 180 }}>
          <Txt bold size={16}>{f.hasProjection ? "Previsione del periodo" : "Spesa nel periodo"}</Txt>
          <Txt size={14} tone="muted">{progress}</Txt>
        </View>
        {note ? <Pill text="Stima indicativa" /> : null}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 14 }}>
        <View style={{ width: "50%", gap: 2 }}>
          <Txt size={14} tone="muted">{f.hasProjection ? "Speso finora" : "Speso nel periodo"}</Txt>
          <Txt bold size={22}>{money(f.spent)}</Txt>
        </View>
        {f.hasProjection ? (
          <View style={{ width: "50%", gap: 2 }}>
            <Txt size={14} tone="muted">Previsti a fine periodo</Txt>
            <Txt bold size={22}>{note ? "≈ " : ""}{money(f.projected)}</Txt>
          </View>
        ) : null}
        <View style={{ width: "50%", gap: 2, paddingRight: 8 }}>
          <Txt size={12} tone="muted">{averageLabel}</Txt>
          <Txt bold={false} size={16}>{f.averageTotal === null ? "n/d" : money(f.averageTotal)}</Txt>
          <Delta reference={f.averageTotal} projected={f.projected} hint="rispetto alla media del periodo" />
        </View>
        {f.previousMonthTotal !== null ? (
          <View style={{ width: "50%", gap: 2 }}>
            <Txt size={12} tone="muted">Mese scorso</Txt>
            <Txt size={16}>{money(f.previousMonthTotal)}</Txt>
            <Delta reference={f.previousMonthTotal} projected={f.projected} hint="rispetto al mese scorso" />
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
        {note ? <Txt size={12} tone="muted">{note}</Txt> : null}
        {month ? (
          <Txt size={12} tone="muted">
            Ritmo usato per i giorni che mancano a fine mese: {money(month.dailyRate)} al giorno ({Math.round(month.currentWeight * 100)}% dal ritmo di questo mese, il resto dalla media dei mesi passati).
          </Txt>
        ) : null}
        {month && month.pendingRecurring.length > 0 ? (
          <Txt size={12} tone="muted">Spese ricorrenti non ancora arrivate, incluse nella previsione: {recurringList(month.pendingRecurring)}</Txt>
        ) : null}
        {f.futureDailyRate !== null ? (
          <Txt size={12} tone="muted">
            {f.futureMonths === 1 ? "Mese successivo" : `${f.futureMonths} mesi successivi`}: {money(f.futureDailyRate)} al giorno, media dei mesi passati.
          </Txt>
        ) : null}
        {f.recurring.length > 0 ? (
          <Txt size={12} tone="muted">Spese ricorrenti contate ogni mese: {recurringList(f.recurring)}</Txt>
        ) : null}
        {filtered ? <Txt size={12} tone="muted">Calcolata sui filtri di negozio e categoria attivi.</Txt> : null}
      </View>
    </View>
  );
}

const Plain = ({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) => (
  <Card title={title} hint={description}>{children}</Card>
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
  const { from, to } = range;
  const valid = from <= to;
  const startIdx = from.endsWith("-01") ? months.indexOf(from.slice(0, 7)) : -1;
  const endIdx = to === monthEnd(to.slice(0, 7)) ? months.indexOf(to.slice(0, 7)) : -1;
  const aligned = startIdx >= 0 && endIdx >= 0;
  const setMonths = (s: number, e: number) =>
    setRange({ from: `${months[s]}-01`, to: monthEnd(months[e]!) });
  const quick = aligned && endIdx === SLIDER_MONTHS - 1 ? String(endIdx - startIdx + 1) : null;
  const QUICK = { "1": "1 mese", "3": "3 mesi", "6": "6 mesi", "12": "1 anno" } as const;
  const title = !aligned
    ? "Personalizzato"
    : startIdx === endIdx
      ? `${MONTHS_LONG[Number(months[startIdx]!.slice(5)) - 1]} ${months[startIdx]!.slice(0, 4)}`
      : `${monthShort(months[startIdx]!)} – ${monthShort(months[endIdx]!)}`;
  const subtitle = !aligned
    ? "Date personalizzate · sposta i cursori per tornare ai mesi"
    : `${endIdx - startIdx + 1 === 1 ? "1 mese" : `${endIdx - startIdx + 1} mesi`}`;

  const data = useQuery({
    queryKey: ["dataset", from, to],
    queryFn: ({ signal }) => loadDataset(from, to, signal),
    enabled: valid,
    placeholderData: keepPreviousData,
  });
  const allLines = useMemo(() => (data.data ? a.buildLines(data.data) : []), [data.data]);
  const lines = useMemo(() => a.filterLines(allLines, filters), [allLines, filters]);
  const products = useMemo(() => a.buildProducts(lines), [lines]);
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
      seriesLabels.push(weekly ? `Settimana del ${short(d)}` : short(d));
    }
  });

  const yearly = from.slice(0, 4) !== to.slice(0, 4) && a.daysBetween(from, to).length > 731;
  const periodOf = (l: a.Line) => l.day.slice(0, yearly ? 4 : 7);
  const periodKeys: string[] = [];
  if (valid) {
    for (let k = from.slice(0, yearly ? 4 : 7); k <= to.slice(0, yearly ? 4 : 7); k = yearly ? String(Number(k) + 1) : a.addMonths(k, 1)) periodKeys.push(k);
  }
  const byPeriod = new Map(a.totalsBy(lines, periodOf).map((x) => [x.key, x]));
  const periodRows = periodKeys.map((k) => ({
    key: k, label: yearly ? k : monthShort(k), value: byPeriod.get(k)?.total ?? 0, n: byPeriod.get(k)?.receipts ?? 0,
  }));

  const h = a.highlights(lines);
  const weekdayTotals = [0, 0, 0, 0, 0, 0, 0];
  lines.forEach((l) => { weekdayTotals[a.weekday(l.day)]! += l.amount; });
  const topWeekday = weekdayTotals.indexOf(Math.max(...weekdayTotals));

  const saving = a.savings(products);
  const savingTotal = a.sum(saving, (s) => s.saving);
  const productSpend = a.sum(products, (p) => p.spent);
  const tips = [
    ...a.storeComparison(products).filter((c) => c.gap >= 0.05).slice(0, 3).map(
      (c) =>
        `${c.product.name} costa il ${percent(c.gap)} in meno da ${c.stores[0]!.store} che da ${c.stores.at(-1)!.store}.`,
    ),
    ...a.unitPrices(products).slice(0, 3).map((g) => {
      const best = g.options[0]!, worst = g.options.at(-1)!;
      return `${capitalize(g.type)}: ${best.product.name} costa il ${percent(1 - best.price / worst.price)} in meno al ${g.unit} di ${worst.product.name}.`;
    }),
    ...saving.slice(0, 3).map(
      (s) =>
        `${s.product.name}: pagandolo sempre ${money(s.best.price)} (${s.best.store}) avresti risparmiato ${money(s.saving)}.`,
    ),
  ];
  const none = (text: string) => <Txt tone="muted" size={14} style={{ textAlign: "center", paddingVertical: 24 }}>{text}</Txt>;

  return (
    <Screen onRefresh={() => data.refetch()}>
      <PageHeader title="Dashboard" description="Dove vanno i tuoi soldi." />
      <Card>
        <Txt size={12} tone="muted" style={{ letterSpacing: 1 }}>PERIODO</Txt>
        <Txt bold size={24}>{title}</Txt>
        <Txt tone="muted" size={14}>{subtitle}</Txt>
        <Choice
          label="Scorciatoie del periodo" hideLabel options={["1", "3", "6", "12"] as const}
          value={quick as "1" | "3" | "6" | "12" | null} labels={QUICK}
          onChange={(n) => n && setMonths(SLIDER_MONTHS - Number(n), SLIDER_MONTHS - 1)}
        />
        <RangeSlider
          count={SLIDER_MONTHS}
          start={aligned ? startIdx : Math.max(0, months.findIndex((m) => m >= from.slice(0, 7)))}
          end={aligned ? endIdx : SLIDER_MONTHS - 1}
          onChange={setMonths}
          labels={[monthShort(months[0]!), monthShort(months[6]!), monthShort(months[11]!)]}
        />
        <View style={{ height: 1, backgroundColor: t.border }} />
        <Txt size={14} tone="muted">Oppure scegli le date esatte, anche oltre l'ultimo anno.</Txt>
        <Row>
          <DateField label="Dal" value={from} onChange={(v) => setRange({ ...range, from: v })} />
          <DateField label="Al" value={to} onChange={(v) => setRange({ ...range, to: v })} />
        </Row>
      </Card>
      {!valid ? (
        <Txt tone="danger">La data finale è prima di quella iniziale.</Txt>
      ) : (
        <>
          {stores.length ? (
            <SelectField
              label="Negozio" allLabel="Tutti i negozi" value={filters.store}
              options={(filters.store && !stores.includes(filters.store) ? [filters.store, ...stores] : stores).map((s) => ({ value: s, label: s }))}
              onChange={(store) => setFilters({ ...filters, store })}
            />
          ) : null}
          <SelectField
            label="Categoria" allLabel="Tutte le categorie" value={filters.category}
            options={CATEGORIES.map((c) => ({ value: c, label: capitalize(c) }))}
            onChange={(category) => setFilters({ ...filters, category: category as a.Filters["category"] })}
          />
          {filtered ? (
            <Button kind="secondary" title="Togli i filtri" onPress={() => setFilters({ store: null, category: null })} />
          ) : null}
        </>
      )}
      {!valid ? null : data.isError && !data.data ? (
        <ErrorCard error={data.error} retry={data.refetch} />
      ) : !data.data ? (
        <Loading label="Caricamento delle statistiche…" />
      ) : (
        <>
          {data.isError ? <ErrorCard error={data.error} retry={data.refetch} /> : null}
          {data.isPlaceholderData ? <Loading /> : null}
          {data.data.truncated ? (
            <Txt tone="warn">Il periodo ha troppi scontrini: i grafici usano solo i 50.000 più recenti. Scegli un periodo più breve.</Txt>
          ) : null}
          {total.count === 0 ? (
            <EmptyState
              icon="dashboard"
              title={filtered ? "Nessuno scontrino con questi filtri" : "Nessuna spesa nel periodo"}
              description="Scegli un altro periodo oppure aggiungi uno scontrino."
              action={<Button kind="brand" title="Aggiungi scontrino" onPress={() => router.push("/add")} />}
            />
          ) : (
            <>
              <DashSection icon="sparkles" title="In sintesi" description="Come sta andando il mese e quanto potresti risparmiare.">
                <Hero
                  total={money(total.total)}
                  subtitle={`${days.length ? `${short(days[0]!)} – ${day(days.at(-1)!)}` : ""} · ${daily.size === 1 ? "1 giorno di spesa" : `${daily.size} giorni di spesa`}`}
                  series={series}
                  labels={seriesLabels}
                  items={[
                    { icon: "receipt", label: "Scontrini", value: String(total.count) },
                    { icon: "receipt", label: "Scontrino medio", value: money(total.average) },
                    ...(days.length ? [{ icon: "calendar" as const, label: "Al giorno", value: money(total.total / days.length) }] : []),
                  ]}
                />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }} style={{ marginHorizontal: -16 }} >
                  <View style={{ width: 4 }} />
                  {h.biggest ? <HighlightCard icon="crown" label="Lo scontrino più alto" value={money(h.biggest.total)} detail={`${h.biggest.store}`} /> : null}
                  {h.favorite ? <HighlightCard icon="store" label="Il tuo negozio" value={h.favorite.key} detail={h.favorite.receipts === 1 ? "1 visita" : `${h.favorite.receipts} visite`} /> : null}
                  {h.topDay ? <HighlightCard icon="calendar" label="Il giorno più caro" value={money(h.topDay.total)} detail={day(h.topDay.key)} /> : null}
                  {total.total > 0 ? <HighlightCard icon="chart" label="Il giorno in cui spendi di più" value={WEEKDAYS[topWeekday]!.toLowerCase()} detail={`${Math.round((weekdayTotals[topWeekday]! / total.total) * 100)}% della spesa`} /> : null}
                  {h.mostBought ? <HighlightCard icon="package" label="Il più comprato" value={h.mostBought.name} detail={`${h.mostBought.purchases.length} volte`} /> : null}
                  <View style={{ width: 4 }} />
                </ScrollView>
                {forecast ? (
                  <Forecast f={forecast} filtered={filtered} />
                ) : history.isError ? (
                  <ErrorCard error={history.error} retry={history.refetch} />
                ) : (
                  <Loading />
                )}
                <Plain title="Risparmio potenziale" description="Se avessi pagato ogni prodotto sempre al miglior prezzo registrato nel periodo.">
                  {saving.length ? (
                    <>
                      <Txt bold size={24} tone="good">{money(savingTotal)}</Txt>
                      <Txt size={14} tone="muted">
                        su {saving.length === 1 ? "1 prodotto" : `${saving.length} prodotti`}
                        {productSpend > 0 ? ` · ${Math.round((savingTotal / productSpend) * 100)}% della spesa per prodotti` : ""}
                      </Txt>
                    </>
                  ) : none("Nessuna differenza di prezzo: servono prodotti comprati più volte.")}
                </Plain>
                <Plain title="Consigli di risparmio" description="Generati dai tuoi scontrini, dal più conveniente.">
                  {tips.length ? tips.map((tip) => <Txt key={tip}>• {tip}</Txt>) : none("Ancora nessun consiglio: servono prodotti comprati più volte o in negozi diversi.")}
                </Plain>
              </DashSection>

              <DashSection icon="chart" title="Andamento generale" description="Dove vanno i soldi nel periodo scelto: mesi, categorie, negozi.">
                <ChartCard
                  title={yearly ? "Spesa per anno" : "Spesa per mese"} description="Totale speso in ogni periodo."
                  table={<DataRows rows={[[yearly ? "Anno" : "Mese", "Importo", "Scontrini"], ...periodRows.map((r) => [r.label, money(r.value), String(r.n)])]} />}
                >
                  <ColumnChart points={periodRows} />
                </ChartCard>
                <ChartCard
                  title="Per categoria" description="Come si divide la spesa del periodo."
                  table={<DataRows rows={[["Categoria", "Importo", "Quota"], ...a.totalsBy(lines, (l) => l.category).map((x) => [capitalize(x.key), money(x.total), `${total.total > 0 ? Math.round((x.total / total.total) * 100) : 0}%`])]} />}
                >
                  <Categories lines={lines} />
                </ChartCard>
                <ChartCard title="Esercenti principali" description="Gli esercenti dove hai speso di più.">
                  <Merchants lines={lines} ranking={storeRanking} />
                </ChartCard>
                <ChartCard title="Flusso della spesa" description="Da quale negozio a quale categoria vanno i tuoi soldi.">
                  <Sankey
                    links={a.flow(lines)} otherLabel="Altri negozi"
                    storeColor={(s) => { const i = storeRanking.indexOf(s); return i >= 0 && i < t.series.length ? t.series[i]! : t.muted; }}
                    categoryColorOf={(c) => categoryColor(c, t)}
                  />
                </ChartCard>
                <ChartCard title="Calendario della spesa" description="Ogni casella è un giorno: più è intensa, più hai speso.">
                  <Calendar lines={lines} from={from} to={spanTo >= from ? spanTo : to} />
                </ChartCard>
                <ChartCard title="Per sorgente" description="Come sono stati inseriti gli scontrini.">
                  <RankBars
                    rows={a.totalsBy(lines, (l) => l.source).map((x) => ({
                      key: x.key, label: SOURCE_LABEL[x.key as a.ReceiptFact["source"]], value: x.total,
                      detail: `${receipts(x.receipts)} · ${Math.round((x.total / total.total) * 100)}%`,
                    }))}
                  />
                </ChartCard>
              </DashSection>

              <DashSection icon="scale" title="Spesa evitabile" description="Quanto di ciò che compri è essenziale, utile o superfluo, secondo la lettura degli scontrini.">
                <ChartCard title="Indice di evitabilità" description="Quota della spesa che si poteva evitare: il superfluo conta per intero, l'utile per metà.">
                  <AvoidabilityOverview lines={lines} />
                </ChartCard>
                <ChartCard title={yearly ? "Evitabilità per anno" : "Evitabilità per mese"} description="Spesa di ogni periodo divisa per livello di evitabilità.">
                  <AvoidabilityByPeriod lines={lines} periodOf={periodOf} label={(k) => (yearly ? k : monthShort(k))} />
                </ChartCard>
              </DashSection>

              <DashSection icon="package" title="Prodotto per prodotto" description="Dalle righe degli scontrini: quali prodotti pesano di più e dove li paghi meno.">
                <ChartCard title="La tua inflazione" description="Quanto sono cambiati i prezzi dei prodotti che compri più volte, pesati su quanto spendi.">
                  {(() => {
                    const i = a.inflation(products);
                    if (!i) return none("Ricompra gli stessi prodotti in giorni diversi per misurare la tua inflazione.");
                    return (
                      <>
                        <Txt bold size={30}>{signed(i.rate)}</Txt>
                        <Txt tone="muted">
                          su {i.tracked === 1 ? "1 prodotto ricomprato" : `${i.tracked} prodotti ricomprati`} · {i.up.length} rincarati · {i.down.length} scesi
                        </Txt>
                        {[...i.up.slice(0, 5), ...i.down.slice(0, 5)].map((c) => (
                          <Line
                            key={c.product.key} title={c.product.name}
                            detail={`${money(c.first)} il ${day(c.firstDay)} → ${money(c.last)} il ${day(c.lastDay)}`}
                            value={signed(c.change)} tone={c.change > 0 ? "danger" : "good"}
                          />
                        ))}
                      </>
                    );
                  })()}
                </ChartCard>
                <ChartCard title="Dove finiscono i soldi" description="I prodotti su cui hai speso di più nel periodo.">
                  {products.length ? (
                    <RankBars
                      limit={10}
                      rows={products.map((p) => ({
                        key: p.key, label: p.name, value: p.spent, color: categoryColor(p.category, t),
                        detail: `${capitalize(p.category)} · ${p.purchases.length === 1 ? "1 acquisto" : `${p.purchases.length} acquisti`} · ${money(p.spent / a.sum(p.purchases, (x) => x.quantity))}/pz`,
                      }))}
                    />
                  ) : none("Nessuna riga prodotto nel periodo: gli scontrini letti dall'AI o inseriti con le righe compaiono qui.")}
                </ChartCard>
                <ChartCard title="Dove perdi di più" description="Differenza tra quanto hai pagato e il miglior prezzo registrato per lo stesso prodotto.">
                  {saving.length ? (
                    <RankBars
                      limit={10} color={t.brand}
                      rows={saving.map((s) => ({
                        key: s.product.key, label: s.product.name, value: s.saving,
                        detail: `miglior prezzo ${money(s.best.price)} (${s.best.store})`,
                      }))}
                    />
                  ) : none("Nessuna differenza di prezzo: servono prodotti comprati più volte.")}
                </ChartCard>
                <ChartCard title="Stesso prodotto, negozi diversi" description="Prezzo medio per negozio; in verde il più economico.">
                  {(() => {
                    const list = a.storeComparison(products).slice(0, 8);
                    if (!list.length) return none("Nessun prodotto con la stessa descrizione comprato in due negozi diversi.");
                    return list.map((c) => (
                      <View key={c.product.key} style={{ gap: 4 }}>
                        <Txt bold>{c.product.name}</Txt>
                        {c.stores.map((s, i) => (
                          <Line
                            key={s.store} title={s.store} value={money(s.price)}
                            detail={i === 0 ? `${percent(c.gap)} in meno` : undefined} tone={i === 0 ? "good" : undefined}
                          />
                        ))}
                      </View>
                    ));
                  })()}
                </ChartCard>
                <ChartCard title="Rincari e ribassi" description="Variazione del prezzo tra il primo e l'ultimo acquisto nel periodo.">
                  {(() => {
                    const list = a.priceChanges(products).filter((c) => Math.abs(c.change) >= 0.001).sort((x, y) => Math.abs(y.change) - Math.abs(x.change)).slice(0, 10);
                    if (!list.length) return none("Nessun prodotto comprato in giorni diversi con un prezzo cambiato.");
                    return list.map((c) => (
                      <Line
                        key={c.product.key} title={c.product.name}
                        detail={`${money(c.first)} il ${day(c.firstDay)} → ${money(c.last)} il ${day(c.lastDay)}`}
                        value={signed(c.change)} tone={c.change > 0 ? "danger" : "good"}
                      />
                    ));
                  })()}
                </ChartCard>
                <ChartCard title="Andamento del prezzo" description="Il prezzo pagato a ogni acquisto, per negozio.">
                  <PriceHistory products={products} storeColor={(s) => { const i = storeRanking.indexOf(s); return i >= 0 && i < t.series.length ? t.series[i]! : t.muted; }} />
                </ChartCard>
                <ChartCard title="Prezzo al kg e al litro" description="Formati e marche dello stesso tipo di prodotto confrontati sul prezzo al kg o al litro.">
                  {(() => {
                    const groups = a.unitPrices(products).slice(0, 6);
                    if (!groups.length) return none("Servono almeno due prodotti dello stesso tipo con il formato scritto nella descrizione (es. \"500G\", \"1L\").");
                    return groups.map((g) => {
                      const max = g.options[g.options.length - 1]!.price;
                      return (
                        <View key={`${g.type}-${g.unit}`} style={{ gap: 6 }}>
                          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
                            <Txt bold>{capitalize(g.type)}</Txt>
                            <Txt size={12} bold style={{ color: t.good }}>{percent(g.gap / 100)} in meno</Txt>
                          </View>
                          {g.options.map((o, i) => (
                            <View key={o.product.key} style={{ gap: 2 }}>
                              <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
                                <Txt size={12} numberOfLines={1} style={{ flex: 1 }}>{o.product.name}</Txt>
                                <Txt size={12} bold={i === 0} style={i === 0 ? { color: t.good } : undefined}>
                                  {i === 0 ? "✓ " : ""}{money(o.price)}/{g.unit}
                                </Txt>
                              </View>
                              <View style={{ height: 8, borderRadius: 4, backgroundColor: t.soft }}>
                                <View style={{ height: 8, borderRadius: 4, width: `${(o.price / max) * 100}%`, backgroundColor: i === 0 ? t.good : t.series[1] }} />
                              </View>
                            </View>
                          ))}
                        </View>
                      );
                    });
                  })()}
                </ChartCard>
                <ChartCard title="Acquisti frequenti" description="Quante volte compri un prodotto e quanto lo paghi in media: in alto a destra quelli su cui conviene concentrarsi. La dimensione è la spesa totale.">
                  {(() => {
                    const list = products.filter((p) => p.purchases.length > 1).sort((x, y) => y.purchases.length - x.purchases.length);
                    if (!list.length) return none("Nessun prodotto comprato più di una volta nel periodo.");
                    return (
                      <Scatter
                        points={list.map((p) => ({
                          x: p.purchases.length, y: p.spent / a.sum(p.purchases, (q) => q.quantity),
                          size: p.spent, label: p.name,
                        }))}
                      />
                    );
                  })()}
                </ChartCard>
              </DashSection>
            </>
          )}
        </>
      )}
    </Screen>
  );
}
