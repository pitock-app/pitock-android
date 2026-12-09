import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState, type ReactNode } from "react";
import { View } from "react-native";
import {
  Button, Card, Choice, DateField, EmptyState, ErrorCard, Field, Line, Loading, PageHeader, Row,
  Screen, Txt,
} from "@/ui/components";
import { Bars, LineChart, Pie, type Point } from "@/ui/charts";
import { EntryEditor, type EntryEdit } from "@/ui/entry-editor";
import { useTheme } from "@/ui/theme";
import * as a from "@/lib/analytics";
import { loadDataset } from "@/lib/dataset";
import {
  capitalize, CATEGORIES, dayKey, formatDate, money, percent, SOURCE_LABEL,
} from "@/lib/format";
import { readLayout, saveLayout, type DashboardLayout } from "@/lib/preferences";

const PERIODS = ["month", "last", "3", "6", "12", "year", "custom"] as const;
type Period = (typeof PERIODS)[number];
const PERIOD_LABEL: Record<Period, string> = {
  month: "Questo mese", last: "Mese scorso", "3": "3 mesi", "6": "6 mesi", "12": "12 mesi",
  year: "Quest'anno", custom: "Date",
};
const WEEKDAYS = [
  "Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica",
];

const day = (key: string) => formatDate(`${key}T12:00:00Z`);
const signed = (ratio: number) => `${ratio > 0 ? "+" : ""}${percent(ratio)}`;
const toPoints = (totals: a.Total[], label = (key: string) => key): Point[] =>
  totals.map((t) => ({
    key: t.key,
    label: label(t.key),
    value: t.total,
    detail: t.receipts === 1 ? "1 scontrino" : `${t.receipts} scontrini`,
  }));

function range(period: Period, today: string, custom: { from: string; to: string }) {
  const month = today.slice(0, 7);
  if (period === "custom") return custom;
  if (period === "year") return { from: `${today.slice(0, 4)}-01-01`, to: today };
  if (period === "last") {
    return { from: `${a.addMonths(month, -1)}-01`, to: a.addDays(`${month}-01`, -1) };
  }
  const months = period === "month" ? 1 : Number(period);
  return { from: `${a.addMonths(month, 1 - months)}-01`, to: today };
}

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

function Merchants({ lines }: { lines: a.Line[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const shown = open ? lines.filter((l) => l.store === open) : [];
  if (open && shown.length) {
    return (
      <>
        <Txt bold>{open}</Txt>
        <Button kind="secondary" title="Tutti i negozi" onPress={() => setOpen(null)} />
        <Lines lines={shown} edit="merchant" />
      </>
    );
  }
  return (
    <>
      <Txt size={13} tone="muted">Tocca un negozio per vedere le sue voci.</Txt>
      <Bars share points={toPoints(a.totalsBy(lines, (l) => l.store))} onPress={setOpen} />
    </>
  );
}

function Categories({ lines }: { lines: a.Line[] }) {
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
  const points = toPoints(a.totalsBy(lines, (l) => l.category), capitalize);
  return (
    <>
      <Pie points={points} />
      <Txt size={13} tone="muted">Tocca una categoria per vedere le sue voci.</Txt>
      <Bars share points={points} onPress={setOpen} />
    </>
  );
}

function Avoidability({ lines, periodOf }: { lines: a.Line[]; periodOf: (l: a.Line) => string }) {
  const [open, setOpen] = useState<a.Level | null>(null);
  const [period, setPeriod] = useState<string | null>(null);
  const periods = [...a.groupBy(lines, periodOf)].sort(([x], [y]) => x.localeCompare(y));
  const shown = period ? lines.filter((l) => periodOf(l) === period) : lines;
  const result = a.avoidability(shown);
  return (
    <>
      <Choice
        label="Periodo" none="Tutto" options={periods.map(([key]) => key)} value={period}
        onChange={setPeriod}
      />
      <Txt bold size={30}>{result.index === null ? "n/d" : `${result.index} su 100`}</Txt>
      <Txt tone="muted">
        {money(result.avoidable)} evitabili: il superfluo conta per intero, l'utile per metà. La
        spesa non classificata è esclusa.
      </Txt>
      <Txt size={13} tone="muted">Tocca un livello per vedere i suoi acquisti.</Txt>
      <Bars
        share
        points={a.LEVELS.map((l) => ({ key: l, label: capitalize(l), value: result.by[l] }))}
        onPress={(key) => setOpen(open === key ? null : (key as a.Level))}
      />
      {open ? (
        <>
          <Txt bold>Acquisti: {open}</Txt>
          <Lines lines={shown.filter((l) => a.levelOf(l) === open)} edit="avoidability" />
        </>
      ) : null}
      {periods.length > 1 ? (
        <>
          <Txt bold>Indice nel tempo</Txt>
          {periods.map(([key, group]) => {
            const r = a.avoidability(group);
            return (
              <Line
                key={key} title={key} value={r.index === null ? "n/d" : String(r.index)}
                detail={a.LEVELS.map((l) => `${l} ${money(r.by[l])}`).join(" · ")}
              />
            );
          })}
        </>
      ) : null}
    </>
  );
}

function Calendar({ lines, from, to }: { lines: a.Line[]; from: string; to: string }) {
  const t = useTheme();
  const months = [...new Set(lines.map((l) => l.day.slice(0, 7)))].sort();
  const [chosen, setChosen] = useState<string | null>(null);
  const month = chosen && months.includes(chosen) ? chosen : months.at(-1);
  if (!month) return <Txt tone="muted">Nessun dato nel periodo.</Txt>;
  const totals = new Map(a.totalsBy(lines, (l) => l.day).map((x) => [x.key, x.total]));
  const max = Math.max(...totals.values(), 0.01);
  const days = a.daysBetween(`${month}-01`, a.addDays(`${a.addMonths(month, 1)}-01`, -1));
  const cells: (string | null)[] = [
    ...new Array<null>(a.weekday(days[0]!)).fill(null),
    ...days,
  ];
  return (
    <>
      <Choice label="Mese" options={months} value={month} onChange={setChosen} />
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {cells.map((d, i) => {
          const value = d ? (totals.get(d) ?? 0) : 0;
          return (
            <View
              key={d ?? `vuota-${i}`}
              accessible={d !== null}
              accessibilityLabel={d ? `${day(d)}: ${money(value)}` : undefined}
              style={{
                width: `${100 / 7}%`, aspectRatio: 1, alignItems: "center",
                justifyContent: "center",
              }}
            >
              {value > 0 ? (
                <View
                  style={{
                    position: "absolute", top: 2, right: 2, bottom: 2, left: 2, borderRadius: 8,
                    backgroundColor: t.brand, opacity: 0.12 + 0.38 * (value / max),
                  }}
                />
              ) : null}
              {d ? <Txt size={13} bold={value > 0}>{Number(d.slice(8))}</Txt> : null}
            </View>
          );
        })}
      </View>
      <Txt size={13} tone="muted">La settimana parte da lunedì. Più intenso = più spesa.</Txt>
      <Txt bold>Media per giorno della settimana</Txt>
      <Bars
        limit={7}
        points={a.weekdayAverages(lines, from, to).map((value, i) => ({
          key: String(i), label: WEEKDAYS[i]!, value,
        }))}
      />
    </>
  );
}

function PriceHistory({ products }: { products: a.Product[] }) {
  const [search, setSearch] = useState("");
  const [key, setKey] = useState<string | null>(null);
  const repeated = products.filter((p) => p.purchases.length > 1);
  if (!repeated.length) return <Txt tone="muted">Nessun prodotto comprato più volte.</Txt>;
  const found = repeated
    .filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()))
    .slice(0, 15);
  const product = found.find((p) => p.key === key) ?? found[0];
  return (
    <>
      <Field label="Cerca un prodotto" value={search} onChangeText={setSearch} />
      <Choice
        label="Prodotto" options={found.map((p) => p.key)} value={product?.key ?? null}
        labels={Object.fromEntries(found.map((p) => [p.key, p.name]))} onChange={setKey}
      />
      {product ? (
        <>
          <LineChart
            label={`Andamento del prezzo di ${product.name}`}
            values={product.purchases.map((p) => p.price)}
          />
          {product.purchases.slice(-12).reverse().map((p, i) => (
            <Line key={i} title={day(p.day)} detail={p.store} value={money(p.price)} />
          ))}
        </>
      ) : (
        <Txt tone="muted">Nessun prodotto trovato.</Txt>
      )}
    </>
  );
}

function Forecast({ filters, today }: { filters: a.Filters; today: string }) {
  const from = `${a.addMonths(today.slice(0, 7), -6)}-01`;
  const history = useQuery({
    queryKey: ["dataset", from, today],
    queryFn: ({ signal }) => loadDataset(from, today, signal),
  });
  const f = useMemo(
    () =>
      history.data
        ? a.forecast(a.filterLines(a.buildLines(history.data), filters), today)
        : null,
    [history.data, filters, today],
  );
  if (!f) {
    return history.isError ? (
      <ErrorCard error={history.error} retry={history.refetch} />
    ) : (
      <Loading />
    );
  }
  return (
    <>
      <Txt bold size={30}>{money(f.projected)}</Txt>
      <Txt tone="muted">
        Previsti a fine mese · speso {money(f.spent)} · giorno {f.dayOfMonth} di {f.days}
      </Txt>
      <LineChart
        label={`Speso ${money(f.spent)}, previsti ${money(f.projected)} a fine mese`}
        values={f.actual} projected={{ steps: f.days, value: f.projected }}
      />
      {f.average !== null ? (
        <Line title={`Media mensile (${f.pastMonths} mesi)`} value={money(f.average)} />
      ) : null}
      {f.previous !== null ? <Line title="Mese scorso" value={money(f.previous)} /> : null}
      <Line title="Ritmo previsto al giorno" value={money(f.daily)} />
      {f.pending.map((p) => (
        <Line
          key={p.store} title={p.store} detail="Spesa ricorrente attesa" value={money(p.amount)}
        />
      ))}
      <Txt size={13} tone="muted">
        {f.pastMonths === 0
          ? "Stima indicativa: senza storico segue solo il ritmo di questo mese."
          : "Stima indicativa basata sul ritmo di questo mese e sui mesi passati."}
      </Txt>
    </>
  );
}

type Section = { id: string; title: string; hint?: string; view: () => ReactNode };

function sections(
  lines: a.Line[], products: a.Product[], from: string, to: string, today: string,
  filters: a.Filters,
): Section[] {
  const yearly = from.slice(0, 4) !== to.slice(0, 4) && a.daysBetween(from, to).length > 731;
  const periodOf = (l: a.Line) => l.day.slice(0, yearly ? 4 : 7);
  const none = (text: string) => <Txt tone="muted">{text}</Txt>;

  return [
    {
      id: "highlights", title: "In breve",
      view: () => {
        const h = a.highlights(lines);
        return (
          <>
            {h.biggest ? (
              <Line
                title="Scontrino più alto" detail={h.biggest.store} value={money(h.biggest.total)}
              />
            ) : null}
            {h.favorite ? (
              <Line
                title="Negozio più frequente" detail={h.favorite.key}
                value={`${h.favorite.receipts}×`}
              />
            ) : null}
            {h.topDay ? (
              <Line
                title="Giorno più caro" detail={day(h.topDay.key)} value={money(h.topDay.total)}
              />
            ) : null}
            {h.mostBought ? (
              <Line
                title="Prodotto più comprato" detail={h.mostBought.name}
                value={`${h.mostBought.purchases.length}×`}
              />
            ) : null}
          </>
        );
      },
    },
    {
      id: "forecast", title: "Previsione di questo mese",
      view: () => <Forecast filters={filters} today={today} />,
    },
    { id: "categories", title: "Categorie", view: () => <Categories lines={lines} /> },
    {
      id: "periods", title: yearly ? "Spesa per anno" : "Spesa per mese",
      view: () => (
        <Bars
          limit={12}
          points={toPoints(a.totalsBy(lines, periodOf)).sort((x, y) => x.key.localeCompare(y.key))}
        />
      ),
    },
    {
      id: "merchants", title: "Negozi",
      view: () => <Merchants lines={lines} />,
    },
    {
      id: "sources", title: "Come li hai inseriti",
      view: () => (
        <Bars
          points={toPoints(
            a.totalsBy(lines, (l) => l.source),
            (key) => SOURCE_LABEL[key as a.ReceiptFact["source"]],
          )}
        />
      ),
    },
    {
      id: "calendar", title: "Calendario",
      view: () => <Calendar lines={lines} from={from} to={to} />,
    },
    {
      id: "flow", title: "Dai negozi alle categorie",
      view: () => (
        <Bars
          points={a.flow(lines).map((f) => ({
            key: `${f.store}|${f.category}`,
            label: `${f.store} › ${capitalize(f.category)}`,
            value: f.total,
          }))}
        />
      ),
    },
    {
      id: "avoidability", title: "Spesa evitabile",
      view: () => <Avoidability lines={lines} periodOf={periodOf} />,
    },
    {
      id: "inflation", title: "La tua inflazione",
      hint: "Prezzi dal primo all'ultimo acquisto, pesati sulla spesa di ogni prodotto.",
      view: () => {
        const i = a.inflation(products);
        if (!i) return none("Servono prodotti comprati in giorni diversi.");
        return (
          <>
            <Txt bold size={30}>{signed(i.rate)}</Txt>
            <Txt tone="muted">
              {i.tracked} prodotti ricomprati · {i.up.length} rincarati · {i.down.length} scesi
            </Txt>
            {[...i.up.slice(0, 5), ...i.down.slice(0, 5)].map((c) => (
              <Line
                key={c.product.key}
                title={c.product.name}
                detail={`${money(c.first)} il ${day(c.firstDay)}, ${money(c.last)} il ${day(c.lastDay)}`}
                value={signed(c.change)}
                tone={c.change > 0 ? "danger" : "good"}
              />
            ))}
          </>
        );
      },
    },
    {
      id: "savings", title: "Risparmio possibile",
      hint: "Se avessi sempre pagato il prezzo più basso trovato nel periodo.",
      view: () => {
        const list = a.savings(products);
        return (
          <>
            <Txt bold size={30}>{money(a.sum(list, (s) => s.saving))}</Txt>
            {list.length ? (
              <Bars
                points={list.map((s) => ({
                  key: s.product.key, label: s.product.name, value: s.saving,
                  detail: `Prezzo migliore: ${money(s.best.price)} · ${s.best.store}`,
                }))}
              />
            ) : (
              none("Nessuna differenza di prezzo tra acquisti dello stesso prodotto.")
            )}
          </>
        );
      },
    },
    {
      id: "tips", title: "Consigli",
      view: () => {
        const tips = [
          ...a.storeComparison(products).filter((c) => c.gap >= 0.05).slice(0, 3).map(
            (c) =>
              `${c.product.name}: da ${c.stores[0]!.store} costa il ${percent(c.gap)} in meno che da ${c.stores.at(-1)!.store}.`,
          ),
          ...a.unitPrices(products).slice(0, 3).map((g) => {
            const best = g.options[0]!;
            return `${capitalize(g.type)}: il più conveniente è ${best.product.name}, a ${money(best.price)} al ${g.unit}.`;
          }),
          ...a.savings(products).slice(0, 3).map(
            (s) =>
              `${s.product.name}: pagandolo sempre ${money(s.best.price)} avresti risparmiato ${money(s.saving)}.`,
          ),
        ];
        return tips.length ? (
          <>{tips.map((tip) => <Txt key={tip}>• {tip}</Txt>)}</>
        ) : (
          none("Servono prodotti comprati più volte o in più negozi.")
        );
      },
    },
    {
      id: "products", title: "Prodotti su cui spendi di più",
      view: () => (
        <Bars
          points={products.map((p) => ({
            key: p.key, label: p.name, value: p.spent, detail: `${p.purchases.length} acquisti`,
          }))}
        />
      ),
    },
    {
      id: "stores", title: "Stesso prodotto, negozi diversi",
      view: () => {
        const list = a.storeComparison(products).slice(0, 8);
        if (!list.length) return none("Nessun prodotto comprato in più negozi.");
        return (
          <>
            {list.map((c) => (
              <View key={c.product.key} style={{ gap: 4 }}>
                <Txt bold>{c.product.name}</Txt>
                {c.stores.map((s, i) => (
                  <Line
                    key={s.store} title={s.store} value={money(s.price)}
                    detail={i === 0 ? "Il più economico" : undefined}
                    tone={i === 0 ? "good" : undefined}
                  />
                ))}
              </View>
            ))}
          </>
        );
      },
    },
    {
      id: "history", title: "Andamento dei prezzi",
      view: () => <PriceHistory products={products} />,
    },
    {
      id: "units", title: "Prezzo al kg e al litro",
      view: () => {
        const groups = a.unitPrices(products).slice(0, 8);
        if (!groups.length) return none("Servono più formati o marche dello stesso prodotto.");
        return (
          <>
            {groups.map((g) => (
              <View key={`${g.type}-${g.unit}`} style={{ gap: 8 }}>
                <Txt bold>{capitalize(g.type)}</Txt>
                <Bars
                  format={(value) => `${money(value)}/${g.unit}`}
                  points={g.options.map((o) => ({
                    key: o.product.key, label: o.product.name, value: o.price,
                  }))}
                />
              </View>
            ))}
          </>
        );
      },
    },
    {
      id: "frequency", title: "Acquisti frequenti",
      view: () => {
        const list = products
          .filter((p) => p.purchases.length > 1)
          .sort((x, y) => y.purchases.length - x.purchases.length);
        if (!list.length) return none("Nessun prodotto comprato più volte.");
        return (
          <Bars
            format={(value) => `${value}×`}
            points={list.map((p) => ({
              key: p.key, label: p.name, value: p.purchases.length,
              detail: `Prezzo medio ${money(p.spent / a.sum(p.purchases, (x) => x.quantity))} · spesa ${money(p.spent)}`,
            }))}
          />
        );
      },
    },
  ];
}

export default function Dashboard() {
  const router = useRouter();
  const today = dayKey(new Date());
  const [period, setPeriod] = useState<Period>("month");
  const [custom, setCustom] = useState({ from: `${today.slice(0, 7)}-01`, to: today });
  const [filters, setFilters] = useState<a.Filters>({ store: null, category: null });
  const [layout, setLayout] = useState<DashboardLayout>(readLayout);
  const [arranging, setArranging] = useState(false);
  const { from, to } = range(period, today, custom);
  const valid = from <= to;

  const data = useQuery({
    queryKey: ["dataset", from, to],
    queryFn: ({ signal }) => loadDataset(from, to, signal),
    enabled: valid,
    placeholderData: keepPreviousData,
  });
  const allLines = useMemo(() => (data.data ? a.buildLines(data.data) : []), [data.data]);
  const lines = useMemo(() => a.filterLines(allLines, filters), [allLines, filters]);
  const products = useMemo(() => a.buildProducts(lines), [lines]);
  const stores = useMemo(
    () => a.totalsBy(allLines, (l) => l.store).slice(0, 30).map((s) => s.key),
    [allLines],
  );
  const total = a.summary(lines);
  const filtered = Boolean(filters.store || filters.category);

  const list = sections(lines, products, from, to, today, filters);
  const position = (id: string) => {
    const saved = layout.order.indexOf(id);
    return saved === -1 ? layout.order.length + list.findIndex((s) => s.id === id) : saved;
  };
  const ordered = [...list].sort((x, y) => position(x.id) - position(y.id));
  const change = (next: DashboardLayout) => {
    setLayout(next);
    saveLayout(next);
  };
  const move = (index: number, by: number) => {
    const order = ordered.map((s) => s.id);
    const [id] = order.splice(index, 1);
    order.splice(index + by, 0, id!);
    change({ ...layout, order });
  };
  const toggle = (id: string) =>
    change({
      ...layout,
      closed: layout.closed.includes(id)
        ? layout.closed.filter((x) => x !== id)
        : [...layout.closed, id],
    });

  return (
    <Screen onRefresh={() => data.refetch()}>
      <PageHeader title="Dashboard" description="Dove vanno i tuoi soldi." />
      <Card>
        <Txt size={12} tone="muted" style={{ letterSpacing: 1 }}>PERIODO</Txt>
        <Txt bold size={24}>{PERIOD_LABEL[period]}</Txt>
        <Txt tone="muted">{valid ? `${day(from)} – ${day(to)}` : ""}</Txt>
        <Choice
          label="Periodo" hideLabel options={PERIODS} value={period} labels={PERIOD_LABEL}
          onChange={(next) => next && setPeriod(next)}
        />
        {period === "custom" ? (
          <Row>
            <DateField
              label="Dal" value={custom.from} onChange={(v) => setCustom({ ...custom, from: v })}
            />
            <DateField
              label="Al" value={custom.to} onChange={(v) => setCustom({ ...custom, to: v })}
            />
          </Row>
        ) : null}
      </Card>
      {!valid ? (
        <Txt tone="danger">La data finale è prima di quella iniziale.</Txt>
      ) : data.isError && !data.data ? (
        <ErrorCard error={data.error} retry={data.refetch} />
      ) : !data.data ? (
        <Loading label="Caricamento delle statistiche…" />
      ) : (
        <>
          {data.isError ? <ErrorCard error={data.error} retry={data.refetch} /> : null}
          {data.isPlaceholderData ? <Loading /> : null}
          {data.data.truncated ? (
            <Txt tone="warn">Troppi scontrini: vedi solo i 50.000 più recenti.</Txt>
          ) : null}
          {stores.length ? (
            <Choice
              label="Negozio" none="Tutti" value={filters.store}
              options={
                filters.store && !stores.includes(filters.store)
                  ? [filters.store, ...stores]
                  : stores
              }
              onChange={(store) => setFilters({ ...filters, store })}
            />
          ) : null}
          <Choice
            label="Categoria" none="Tutte" options={CATEGORIES} value={filters.category}
            onChange={(category) => setFilters({ ...filters, category })}
          />
          {filtered ? (
            <Button
              kind="secondary" title="Togli i filtri"
              onPress={() => setFilters({ store: null, category: null })}
            />
          ) : null}
          {total.count === 0 ? (
            <EmptyState
              icon="dashboard"
              title={filtered ? "Nessuna spesa con questi filtri" : "Nessuna spesa nel periodo"}
              description="Scegli un altro periodo oppure aggiungi uno scontrino."
              action={
                <Button kind="brand" title="Aggiungi scontrino" onPress={() => router.push("/add")} />
              }
            />
          ) : (
            <>
              <Card>
                <Txt tone="muted">Hai speso</Txt>
                <Txt bold size={36}>{money(total.total)}</Txt>
                <Line title="Scontrini" value={String(total.count)} />
                <Line title="Media per scontrino" value={money(total.average)} />
                <Line
                  title="Al giorno"
                  value={money(total.total / a.daysBetween(from, to).length)}
                />
                <Line title="Giorni con spese" value={String(total.activeDays)} />
              </Card>
              <Button
                kind="secondary"
                title={arranging ? "Fine" : "Personalizza la dashboard"}
                onPress={() => setArranging(!arranging)}
              />
              {arranging ? (
                <Button
                  kind="secondary" title="Ripristina l'ordine"
                  onPress={() => change({ order: [], closed: [] })}
                />
              ) : null}
              {ordered.map((s, i) => {
                const closed = layout.closed.includes(s.id);
                return (
                  <Card key={s.id} title={s.title} hint={closed ? undefined : s.hint}>
                    {arranging ? (
                      <Row>
                        <Button
                          kind="secondary" title="Su" disabled={i === 0}
                          onPress={() => move(i, -1)}
                        />
                        <Button
                          kind="secondary" title="Giù" disabled={i === ordered.length - 1}
                          onPress={() => move(i, 1)}
                        />
                        <Button
                          kind="secondary" title={closed ? "Mostra" : "Chiudi"}
                          onPress={() => toggle(s.id)}
                        />
                      </Row>
                    ) : closed ? (
                      <Button kind="secondary" title="Mostra" onPress={() => toggle(s.id)} />
                    ) : (
                      s.view()
                    )}
                  </Card>
                );
              })}
            </>
          )}
        </>
      )}
    </Screen>
  );
}
