import { Children, cloneElement, isValidElement, useEffect, useRef, useState, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { Pressable, ScrollView, View, type LayoutChangeEvent } from "react-native";
import { GestureDetector, usePanGesture, type PanGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedProps, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, {
  Circle, Defs, G, Line as SvgLine, LinearGradient, Path, Polyline, RadialGradient, Rect, Stop,
  Text as SvgText, TSpan,
} from "react-native-svg";
import { addDays, addMonths } from "@/lib/analytics";
import { percent } from "@/lib/format";
import { readLayout, saveLayout } from "@/lib/preferences";
import {
  formatCompactCurrency, formatCurrency as money, formatDate, formatDayRange, formatNumber, formatPeriodKey, formatShortDay,
} from "@/lib/shared/format";
import { DataTable, DateField, Details, Field, ring, Select, Txt } from "./components";
import { AnimatedNumber, BarList, ChartTooltip, GridLines, niceTicks, useCountUp, XAxisLabels, YAxisLabels } from "./charts";
import { intensity, spendingCalendar, weekdayRhythm } from "@/lib/shared/insights";
import { mixOklab } from "./color";
import { GradientText } from "./gradient-text";
import { Icon, type IconName } from "./icons";
import { CSS_EASING, DURATION, EASING, animateIn, stagger } from "./motion";
import { useTheme, type Theme } from "./theme";
import { alpha, tokens } from "./tokens";

const layoutListeners = new Set<() => void>();
let layoutVersion = 0;
const persistLayout = (layout: Parameters<typeof saveLayout>[0]) => {
  saveLayout(layout);
  layoutListeners.forEach((l) => l());
};

/** Layout locale (ordine e card chiuse): `customized` se diverso dal predefinito, `reset` lo ripristina. */
export function useDashboardLayout() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    layoutListeners.add(l);
    return () => void layoutListeners.delete(l);
  }, []);
  const { order, closed } = readLayout();
  return {
    customized: order.length > 0 || closed.length > 0,
    version: layoutVersion,
    reset: () => { layoutVersion++; persistLayout({ order: [], closed: [] }); },
  };
}

/** Importo compatto sugli assi, come `formatCompactCurrency` della web. */
export const compact = (v: number) => formatCompactCurrency(v);

/** Stessi colori fissi per categoria del sito (CATEGORY_COLORS), nella variante del tema. */
const CATEGORIES = ["alimentari", "ristorazione", "carburante", "casa", "salute", "svago"];
export const categoryColor = (category: string, t: Theme) =>
  t.series[CATEGORIES.indexOf(category)] ?? t.mutedForeground;

function useWidth() {
  const [width, setWidth] = useState(0);
  return [width, (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width))] as const;
}

/** Tooltip come quello del sito (ChartTooltip): "etichetta" e, se c'è, una riga "Importo : valore". */
type TipState = { x: number; y: number; text: string; color?: string };
function Bubble({ tip, w, h = 256 }: { tip: TipState | null; w: number; h?: number }) {
  const t = useTheme();
  const parts = tip ? tip.text.split(" · ") : [];
  const value = parts.length > 1 ? parts.pop()! : null;
  return (
    <ChartTooltip
      point={tip && w > 0 ? { x: tip.x, y: tip.y } : null}
      area={{ x: 0, y: 0, width: w, height: h }}
      label={parts.join(" · ")}
      items={value ? [{ name: "Importo", value, color: tip?.color ?? t.chart1 }] : []}
    />
  );
}

/** Dito che scorre in orizzontale sul grafico: non ruba lo scorrimento verticale della pagina. */
function useScrub(at: (x: number, y: number) => void) {
  return usePanGesture({
    runOnJS: true, activeOffsetX: [-6, 6], failOffsetY: [-14, 14],
    onActivate: (e) => at(e.x, e.y), onUpdate: (e) => at(e.x, e.y),
  });
}

/** Stato condiviso del trascinamento di un gruppo: chi si muove, di quanto, dove finirebbe. */
type Drag = {
  from: { value: number }; to: { value: number }; dy: { value: number }; shift: { value: number };
  heights: { current: number[] }; drop: (from: number, to: number) => void;
};
const GAP = 16;

/** Una card ordinabile: segue il dito dopo 4px sulla maniglia, le altre si spostano (250ms ease). */
function DragSlot({ index, drag, children }: { index: number; drag: Drag; children: ReactElement<ChartCardProps> }) {
  const t = useTheme();
  const pan = usePanGesture({
    runOnJS: true, minDistance: 4,
    onActivate: () => {
      drag.from.value = index; drag.to.value = index; drag.dy.value = 0;
      drag.shift.value = (drag.heights.current[index] ?? 0) + GAP;
    },
    onUpdate: (e) => {
      drag.dy.value = e.translationY;
      const h = drag.heights.current, n = h.length;
      let to = index, acc = 0;
      if (e.translationY > 0) {
        for (let i = index + 1; i < n; i++) {
          const step = (h[i] ?? 0) + GAP;
          if (e.translationY > acc + step / 2) { to = i; acc += step; } else break;
        }
      } else {
        for (let i = index - 1; i >= 0; i--) {
          const step = (h[i] ?? 0) + GAP;
          if (-e.translationY > acc + step / 2) { to = i; acc += step; } else break;
        }
      }
      drag.to.value = to;
    },
    onFinalize: () => {
      const { value: from } = drag.from, { value: to } = drag.to;
      drag.from.value = -1; drag.to.value = -1; drag.dy.value = 0;
      if (from === index && to !== index && to >= 0) drag.drop(from, to);
    },
  });
  // Solo i valori condivisi entrano nel worklet: catturare `drag` congelerebbe anche `heights`.
  const { from: fromV, to: toV, dy: dyV, shift: shiftV } = drag;
  // ring-2 ring-ring/40 shadow-xl della card trascinata: niente scala né opacità.
  const lifted = `${ring(alpha(t.ring, 0.4), 2)}, ${tokens.shadow.xl}`;
  const style = useAnimatedStyle(() => {
    const from = fromV.value, to = toV.value;
    if (from === index) {
      return { zIndex: 10, transform: [{ translateY: dyV.value }], boxShadow: lifted };
    }
    let y = 0;
    if (from >= 0) {
      if (from < to && index > from && index <= to) y = -shiftV.value;
      else if (from > to && index >= to && index < from) y = shiftV.value;
    }
    return {
      zIndex: 0, boxShadow: "0 0 0 0 transparent",
      transform: [{ translateY: withTiming(y, { duration: 250, easing: EASING.css }) }],
    };
  });
  return (
    <Animated.View
      style={[{ borderRadius: tokens.radius.xl }, style]}
      onLayout={(e: LayoutChangeEvent) => { drag.heights.current[index] = e.nativeEvent.layout.height; }}
    >
      {cloneElement(children, { gesture: pan })}
    </Animated.View>
  );
}

/** Gruppo di grafici: icona su fondo ambra, titolo, una riga di spiegazione; entra con fade + y16 (700ms). */
export function DashSection({
  icon, title, description, children,
}: { icon: IconName; title: string; description: string; children: ReactNode }) {
  const t = useTheme();
  const [order, setOrder] = useState(() => readLayout().order);
  // Le card ordinabili cambiano posto tra loro; il resto resta dov'è. Ordine salvato per titolo.
  const items = Children.toArray(children);
  const slots = items.flatMap((c, i) => (isValidElement(c) && c.type === ChartCard ? [i] : []));
  const cards = slots.map((i) => items[i] as ReactElement<ChartCardProps>);
  const titles = cards.map((c) => c.props.title);
  const known = order.filter((id) => titles.includes(id));
  const sorted = [...known, ...titles.filter((id) => !known.includes(id))];
  const heights = useRef<number[]>([]);
  const from = useSharedValue(-1), to = useSharedValue(-1), dy = useSharedValue(0), shift = useSharedValue(0);
  const drop = (a: number, b: number) => {
    const next = [...sorted];
    next.splice(b, 0, next.splice(a, 1)[0]!);
    const merged = [...order.filter((id) => !titles.includes(id)), ...next];
    setOrder(merged);
    persistLayout({ ...readLayout(), order: merged });
  };
  const drag: Drag = { from, to, dy, shift, heights, drop };
  slots.forEach((slot, n) => {
    const title = sorted[n]!;
    const card = cards.find((c) => c.props.title === title)!;
    items[slot] = <DragSlot key={title} index={n} drag={drag}>{card}</DragSlot>;
  });
  return (
    <Animated.View style={[{ gap: GAP }, animateIn({ duration: DURATION.enter700, y: 16 })]}>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
        <View
          style={{
            width: 36, height: 36, borderRadius: tokens.radius.xl, backgroundColor: t.brandSoft,
            alignItems: "center", justifyContent: "center",
          }}
        >
          <Icon name={icon} size={18} color={mixOklab(t.brand, t.foreground, 0.7)} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt size="lg" weight="semibold" tracking="tight" accessibilityRole="header">{title}</Txt>
          <Txt size="sm" tone="muted">{description}</Txt>
        </View>
      </View>
      {items}
    </Animated.View>
  );
}

/** Pulsante quadrato dell'header della card (CARD_CONTROL): 44, rounded-md, icona 16 muted. */
const CardControl = ({ children }: { children: ReactNode }) => (
  <View style={{ width: 44, height: 44, borderRadius: tokens.radius.md, alignItems: "center", justifyContent: "center" }}>
    {children}
  </View>
);

/** Riquadro di un grafico: maniglia, titolo, descrizione, freccia per chiuderlo e "Dati del grafico". */
type ChartCardProps = {
  title: string; description: string; children: ReactNode; table?: ReactNode;
  /** Gesto di trascinamento, passato da DashSection. */
  gesture?: PanGesture;
};

export function ChartCard({
  title, description, children, table, gesture,
}: ChartCardProps) {
  const t = useTheme();
  // Card chiuse ricordate sul dispositivo, per titolo (come `collapsed` del sito).
  const [closed0, setClosed] = useState(() => readLayout().closed.includes(title));
  // Senza controlli (fuori da una griglia ordinabile) la card resta fissa e sempre aperta.
  const closed = gesture ? closed0 : false;
  const toggle = () => {
    const layout = readLayout();
    persistLayout({ ...layout, closed: closed ? layout.closed.filter((x) => x !== title) : [...layout.closed, title] });
    setClosed(!closed);
  };
  return (
    <View
      style={{
        backgroundColor: t.card, borderColor: t.border, borderWidth: 1, borderRadius: tokens.radius.xl,
        padding: 16, gap: 12,
      }}
    >
      <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
        {gesture ? (
          <GestureDetector gesture={gesture}>
            <View
              accessible accessibilityRole="button" accessibilityLabel={`Sposta «${title}»`}
              accessibilityHint="Trascina per spostare la card" collapsable={false}
              style={{ marginVertical: -8, marginLeft: -8 }}
            >
              <CardControl><Icon name="grip-vertical" size={16} color={t.mutedForeground} /></CardControl>
            </View>
          </GestureDetector>
        ) : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt weight="semibold">{title}</Txt>
          {closed ? null : <Txt size="sm" tone="muted">{description}</Txt>}
        </View>
        {gesture ? (
        <Pressable
          accessibilityRole="button" accessibilityState={{ expanded: !closed }}
          accessibilityLabel={`${closed ? "Apri" : "Chiudi"} «${title}»`}
          onPress={toggle} style={{ marginVertical: -8, marginRight: -8 }}
        >
          <CardControl>
            <Animated.View
              style={{
                transform: [{ rotate: closed ? "-90deg" : "0deg" }],
                transitionProperty: "transform", transitionDuration: DURATION.base,
                transitionTimingFunction: CSS_EASING.standard,
              }}
            >
              <Icon name="chevron-down" size={16} color={t.mutedForeground} />
            </Animated.View>
          </CardControl>
        </Pressable>
        ) : null}
      </View>
      {closed ? null : (
        <>
          {children}
          {table ? (
            <Details summary="Dati del grafico">
              <ScrollView nestedScrollEnabled overScrollMode="never" style={{ maxHeight: 288 }}>{table}</ScrollView>
            </Details>
          ) : null}
        </>
      )}
    </View>
  );
}

/** Tabella dei dati sotto il grafico (DataTable della web): la prima riga è l'intestazione. */
export function DataRows({ rows }: { rows: string[][] }) {
  return (
    <DataTable
      headers={rows[0] ?? []}
      rows={rows.slice(1).map((cells, i) => ({ key: `${i}-${cells[0]}`, cells }))}
    />
  );
}

/** Aurora ambra e blu del fondo dell'hero e tinta delle pillole: radial-gradient a raggi fissi in dp. */
function Radial({
  id, w, h, at, rx, ry, color, opacity, stop,
}: { id: string; w: number; h: number; at: "left" | "right"; rx: number; ry: number; color: string; opacity: number; stop: number }) {
  return (
    <Svg style={{ position: "absolute", top: 0, left: 0 }} width={w} height={h} pointerEvents="none">
      <Defs>
        <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={at === "left" ? 0 : w} cy={0} rx={rx} ry={ry} fx={at === "left" ? 0 : w} fy={0}>
          <Stop offset={0} stopColor={color} stopOpacity={opacity} />
          <Stop offset={stop} stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width={w} height={h} fill={`url(#${id})`} />
    </Svg>
  );
}

/** Spesa del periodo (.dash-hero): totale in grande, tre misure e andamento giorno per giorno a filo. */
export function Hero({
  total, subtitle, items, series, labels,
}: {
  total: number; subtitle: string; series: number[]; labels?: string[];
  items: { icon: IconName; label: string; value: number; format: (v: number) => string }[];
}) {
  const t = useTheme();
  const dark = t.scheme === "dark";
  const [w, onLayout] = useWidth();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const h = 96;
  const max = Math.max(...series, 0.01);
  const x = (i: number) => (i / Math.max(series.length - 1, 1)) * w;
  const y = (v: number) => 4 + (h - 4) * (1 - v / max);
  const [sel, setSel] = useState<number | null>(null);
  const scrub = useScrub((px) =>
    setSel(Math.min(Math.max(Math.round((px / Math.max(w, 1)) * (series.length - 1)), 0), series.length - 1)));
  // Curva morbida (monotone di recharts): punti medi come controlli.
  const path = series.reduce((d, v, i) => {
    if (i === 0) return `M ${x(0)} ${y(v)}`;
    const mx = (x(i - 1) + x(i)) / 2;
    return `${d} C ${mx} ${y(series[i - 1]!)} ${mx} ${y(v)} ${x(i)} ${y(v)}`;
  }, "");
  const rows: (typeof items)[] = [];
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2));
  const totalValue = useCountUp(total);
  return (
    <Animated.View
      onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={[
        {
          borderRadius: tokens.radius["2xl"], borderWidth: 1, borderColor: t.border, backgroundColor: t.card,
          overflow: "hidden",
          boxShadow: dark
            ? `inset 0 1px 0 0 rgba(255,255,255,0.06), 0 24px 60px -24px ${alpha(t.brand, 0.35)}`
            : `inset 0 1px 0 0 ${alpha(tokens.palette.white, 0.6)}, 0 20px 50px -24px ${alpha(t.brand, 0.45)}`,
        },
        animateIn({ duration: DURATION.enter500, y: 8 }),
      ]}
    >
      {box.w > 0 ? (
        <>
          <Radial id="hero-a" w={box.w} h={box.h} at="left" rx={960} ry={288} color={t.brand} opacity={0.22} stop={0.6} />
          <Radial id="hero-b" w={box.w} h={box.h} at="right" rx={640} ry={256} color={t.series1} opacity={0.16} stop={0.65} />
        </>
      ) : null}
      <View style={{ padding: 20, paddingBottom: series.length > 1 ? 0 : 20, gap: 20 }}>
        <View>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <Icon name="wallet" size={16} color={t.brand} />
            <Txt size="sm" weight="medium" tone="muted">Totale speso</Txt>
          </View>
          <GradientText
            size="4xl" weight="bold" tracking="tight"
            gradient={`linear-gradient(100deg, ${t.foreground} 30%, ${mixOklab(t.brand, t.foreground, 0.85)})`}
            style={{ marginTop: 4, fontVariant: ["tabular-nums"] }}
          >
            {money(totalValue)}
          </GradientText>
          <Txt size="sm" tone="muted" style={{ marginTop: 8 }}>{subtitle}</Txt>
        </View>
        <View style={{ gap: 8 }}>
          {rows.map((row, r) => (
            <View key={r} style={{ flexDirection: "row", gap: 8 }}>
              {row.map((it) => (
                <View
                  key={it.label}
                  style={{
                    flex: 1, minWidth: 0, borderRadius: tokens.radius.xl, borderWidth: 1, borderColor: t.border,
                    backgroundColor: alpha(t.background, 0.6), padding: 12,
                  }}
                >
                  <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                    <Icon name={it.icon} size={14} color={t.mutedForeground} />
                    <Txt size="xs" tone="muted">{it.label}</Txt>
                  </View>
                  <AnimatedNumber
                    value={it.value} format={it.format} size="lg" weight="semibold"
                    style={{ marginTop: 4, fontVariant: ["tabular-nums"] }}
                  />
                </View>
              ))}
              {row.length === 1 ? <View style={{ flex: 1 }} /> : null}
            </View>
          ))}
        </View>
      </View>
      {series.length > 1 ? (
        <GestureDetector gesture={scrub}>
          <View onLayout={onLayout} collapsable={false} style={{ height: h, marginTop: 16 }}>
            <Bubble
              tip={sel !== null ? { x: x(sel), y: y(series[sel]!), text: `${labels?.[sel] ?? ""} · ${money(series[sel]!)}` } : null}
              w={w} h={h}
            />
            {w > 0 ? (
              <Svg width={w} height={h}>
                <Defs>
                  <LinearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={t.chart1} stopOpacity={0.45} />
                    <Stop offset="1" stopColor={t.chart1} stopOpacity={0} />
                  </LinearGradient>
                </Defs>
                <Path d={`${path} L ${w} ${h} L 0 ${h} Z`} fill="url(#area)" />
                <Path d={path} fill="none" stroke={t.chart1} strokeWidth={2} />
                {sel !== null ? (
                  <SvgLine x1={x(sel)} x2={x(sel)} y1={0} y2={h} stroke={t.chart1} strokeOpacity={0.4} />
                ) : null}
              </Svg>
            ) : null}
          </View>
        </GestureDetector>
      ) : null}
    </Animated.View>
  );
}

/** Pillola dei "momenti del periodo" (.dash-pill): tinta della serie, ingresso sfalsato, link se `onPress`. */
export function HighlightCard({
  icon, label, value, detail, tone, index = 0, onPress,
}: { icon: IconName; label: string; value: string; detail?: string; tone: string; index?: number; onPress?: () => void }) {
  const t = useTheme();
  const [pressed, setPressed] = useState(false);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const lift = pressed && Boolean(onPress);
  const text = value.charAt(0).toUpperCase() + value.slice(1);
  return (
    <Animated.View style={[{ minWidth: 176 }, animateIn({ duration: DURATION.enter500, y: 12, delay: stagger(index), fill: "both" })]}>
      <Pressable
        style={{ flex: 1 }}
        disabled={!onPress} onPress={onPress} accessibilityRole={onPress ? "link" : undefined}
        onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)}
      >
        <Animated.View
          onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
          style={{
            flex: 1, minWidth: 176, borderRadius: tokens.radius["2xl"], borderWidth: 1, borderColor: t.border,
            backgroundColor: t.card, padding: 16, overflow: "hidden",
            transform: [{ translateY: lift ? -2 : 0 }],
            boxShadow: lift ? `0 12px 30px -16px ${alpha(tone, 0.6)}` : "0 0 0 0 transparent",
            transitionProperty: ["transform", "boxShadow"], transitionDuration: DURATION.slow,
            transitionTimingFunction: CSS_EASING.css,
          }}
        >
          {box.w > 0 ? <Radial id={`pill-${index}`} w={box.w} h={box.h} at="right" rx={224} ry={128} color={tone} opacity={0.18} stop={0.7} /> : null}
          <View style={{ width: 36, height: 36, borderRadius: tokens.radius.full, alignItems: "center", justifyContent: "center", backgroundColor: alpha(tone, 0.22) }}>
            <Icon name={icon} size={18} color={tone} />
          </View>
          <Txt size="xs" weight="medium" tone="muted" style={{ marginTop: 12 }}>{label}</Txt>
          <Txt size="lg" weight="semibold" numberOfLines={2} style={{ marginTop: 2, lineHeight: 18 * tokens.leading.tight }}>{text}</Txt>
          {detail ? <Txt size="xs" tone="muted" numberOfLines={1} style={{ marginTop: 4 }}>{detail}</Txt> : null}
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

/** Legenda in riga (xs): campione 16×2 pieno o tratteggiato e etichetta. */
function Legend({ items }: { items: { label: string; color: string; dash?: boolean }[] }) {
  return (
    <View style={{ flexDirection: "row", gap: 16, flexWrap: "wrap" }}>
      {items.map((i) => (
        <View key={i.label} style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
          <Svg width={16} height={2}>
            <SvgLine x1={0} y1={1} x2={16} y2={1} stroke={i.color} strokeWidth={2} strokeDasharray={i.dash ? "5 4" : undefined} />
          </Svg>
          <Txt size="xs">{i.label}</Txt>
        </View>
      ))}
    </View>
  );
}

/** Griglia, assi e tacche comuni dei grafici cartesiani (margini 8/8/0/0, Y largo 56, X alto 30). */
function plot(w: number, H: number, max: number) {
  const L = 56, R = 8, T = 8, B = 30;
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1] || 1;
  return { L, R, T, B, ticks, y: (v: number) => T + (H - T - B) * (1 - v / top), right: w - R, bottom: H - B };
}

/** Linea cumulata con assi, griglia, proiezione tratteggiata e media (ForecastCard della web). */
export function AxisLine({
  actual, steps, projected, average, xLabels, label, showProjection = true, path, dayLabels,
}: {
  /** Etichetta del giorno per indice, per il tooltip. */
  dayLabels?: string[];
  /** Punti della proiezione (indice del giorno e valore), se non è una retta. */
  path?: [number, number][];
  actual: number[]; steps: number; projected: number; average: number | null; showProjection?: boolean;
  xLabels: [number, string][]; label: string;
}) {
  const t = useTheme();
  const [w, onLayout] = useWidth();
  const H = 160;
  const max = Math.max(...actual, projected, average ?? 0, 0);
  const { L, R, T, ticks, y, right, bottom } = plot(w, H, max);
  const x = (i: number) => L + (i / Math.max(steps - 1, 1)) * (w - L - R);
  const last = actual.length - 1;
  const [sel, setSel] = useState<number | null>(null);
  const scrub = useScrub((px) =>
    setSel(Math.min(Math.max(Math.round(((px - L) / Math.max(w - L - R, 1)) * (steps - 1)), 0), steps - 1)));
  const spent = sel !== null && sel <= last ? actual[sel]! : null;
  const proj = sel !== null && showProjection ? path?.find(([i]) => i === sel)?.[1] ?? null : null;
  const items = [
    ...(spent !== null ? [{ name: "Speso", value: money(spent), color: t.chart1 }] : []),
    ...(proj !== null ? [{ name: "Proiezione", value: money(proj), color: t.chart1 }] : []),
  ];
  return (
    <View onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={label} style={{ gap: 12 }}>
      <GestureDetector gesture={scrub}>
        <View collapsable={false} style={{ height: H }}>
          {w > 0 ? (
            <>
              <Svg width={w} height={H}>
                <GridLines ys={ticks.map(y)} x1={L} x2={right} />
                <YAxisLabels ticks={ticks} y={y} format={compact} />
                {average !== null ? (
                  <SvgLine x1={L} x2={right} y1={y(average)} y2={y(average)} stroke={t.mutedForeground} strokeWidth={1.5} opacity={0.6} />
                ) : null}
                <Polyline points={actual.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke={t.chart1} strokeWidth={2} />
                {showProjection && last >= 0 ? (
                  <Polyline
                    points={
                      path?.length
                        ? path.map(([i, v]) => `${x(i)},${y(v)}`).join(" ")
                        : `${x(last)},${y(actual[last]!)} ${x(steps - 1)},${y(projected)}`
                    }
                    fill="none" stroke={t.chart1} strokeWidth={2} strokeDasharray="5 4"
                  />
                ) : null}
                <XAxisLabels axisLine x1={L} x2={right} top={bottom} items={xLabels.map(([i, text]) => ({ x: x(i), label: text }))} />
                {sel !== null && items.length ? (
                  <SvgLine x1={x(sel)} x2={x(sel)} y1={T} y2={bottom} stroke={t.chart1} strokeOpacity={0.4} />
                ) : null}
              </Svg>
              <ChartTooltip
                point={sel !== null && items.length ? { x: x(sel), y: y(spent ?? proj!) } : null}
                area={{ x: L, y: T, width: w - L - R, height: bottom - T }}
                label={sel !== null ? dayLabels?.[sel] ?? "" : ""} items={items}
              />
            </>
          ) : null}
        </View>
      </GestureDetector>
      <Legend
        items={[
          { label: "Speso", color: t.chart1 },
          ...(showProjection ? [{ label: "Proiezione", color: t.chart1, dash: true }] : []),
          ...(average !== null ? [{ label: "Spesa media", color: t.mutedForeground }] : []),
        ]}
      />
    </View>
  );
}

/** Barre verticali per periodo (BarChart h-64, maxBarSize 36, raggio [4,4,0,0], cursore banda muted .6). */
export function ColumnChart({
  points, dashedGrid,
}: {
  dashedGrid?: boolean;
  points: { label: string; title?: string; value: number; parts?: { value: number; color: string; opacity?: number }[] }[];
}) {
  const t = useTheme();
  const [w, onLayout] = useWidth();
  const [sel, setSel] = useState<number | null>(null);
  const H = 256;
  const { L, R, T, ticks, y, right, bottom } = plot(w, H, Math.max(...points.map((p) => p.value), 0));
  const inner = w - L - R;
  const step = inner / Math.max(points.length, 1);
  const bar = Math.min(36, step * 0.8);
  // Etichette senza sovrapporsi (minTickGap 8, preserveEnd): una ogni `skip` colonne, dall'ultima.
  const widest = Math.max(...points.map((p) => p.label.length), 1) * 6.5 + 8;
  const skip = Math.max(1, Math.ceil(widest / Math.max(step, 1)));
  const scrub = useScrub((px) => setSel(Math.min(Math.max(Math.floor((px - L) / step), 0), points.length - 1)));
  const p = sel !== null ? points[sel] : undefined;
  const cx = (i: number) => L + step * i + step / 2;
  return (
    <View onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel="Spesa per periodo">
      <GestureDetector gesture={scrub}>
        <View collapsable={false} style={{ height: H }}>
          {w > 0 ? (
            <>
              <Svg width={w} height={H}>
                <GridLines ys={ticks.map(y)} x1={L} x2={right} dash={dashedGrid ? "2 4" : undefined} />
                <YAxisLabels ticks={ticks} y={y} format={compact} />
                {sel !== null && !points[sel]?.parts ? (
                  <Rect x={L + step * sel} y={T} width={step} height={bottom - T} fill={t.soft} opacity={0.6} />
                ) : null}
                {points.map((q, i) => (
                  <G key={`${q.label}-${i}`}>
                    {q.parts ? (
                      (() => {
                        let acc = 0;
                        const topK = q.parts.reduce((m, part, k) => (part.value > 0 ? k : m), -1);
                        return q.parts.map((part, k) => {
                          const y0 = y(acc), y1 = y(acc + part.value);
                          acc += part.value;
                          const x0 = cx(i) - bar / 2, x1 = cx(i) + bar / 2, r = Math.min(4, Math.max(y0 - y1, 0), bar / 2);
                          // Raggio solo sul segmento in cima alla pila.
                          const d = k === topK
                            ? `M ${x0} ${y0} V ${y1 + r} Q ${x0} ${y1} ${x0 + r} ${y1} H ${x1 - r} Q ${x1} ${y1} ${x1} ${y1 + r} V ${y0} Z`
                            : `M ${x0} ${y0} V ${y1} H ${x1} V ${y0} Z`;
                          return <Path key={k} d={d} fill={part.color} opacity={part.opacity ?? 1} stroke={t.card} strokeWidth={2} />;
                        });
                      })()
                    ) : (
                      <Path
                        fill={t.chart2}
                        d={(() => {
                          const top = y(q.value), r = Math.min(4, bar / 2, Math.max(bottom - top, 0));
                          const x0 = cx(i) - bar / 2, x1 = cx(i) + bar / 2;
                          return `M ${x0} ${bottom} V ${top + r} Q ${x0} ${top} ${x0 + r} ${top} H ${x1 - r} Q ${x1} ${top} ${x1} ${top + r} V ${bottom} Z`;
                        })()}
                      />
                    )}
                    <Rect
                      x={L + step * i} y={T} width={step} height={bottom - T} fill="transparent"
                      onPress={() => setSel(sel === i ? null : i)}
                    />
                  </G>
                ))}
                <XAxisLabels
                  axisLine x1={L} x2={right} top={bottom}
                  items={points.flatMap((q, i) => ((points.length - 1 - i) % skip === 0 ? [{ x: cx(i), label: q.label }] : []))}
                />
              </Svg>
              <ChartTooltip
                point={p && sel !== null ? { x: cx(sel), y: y(p.value) } : null}
                area={{ x: L, y: T, width: inner, height: bottom - T }}
                label={p ? p.title ?? p.label : ""}
                items={p ? [{ name: "Importo", value: money(p.value), color: t.chart2 }] : []}
              />
            </>
          ) : null}
        </View>
      </GestureDetector>
    </View>
  );
}

/** Ciambella con spicchi staccati da un filo del colore della card, più legenda cliccabile. */
export function Donut({
  slices, onPress, hint,
}: {
  slices: { key: string; label: string; value: number; color: string }[];
  onPress?: (key: string) => void; hint?: string;
}) {
  const t = useTheme();
  const [sel, setSel] = useState<{ key: string; x?: number; y?: number } | null>(null);
  const total = slices.reduce((s, p) => s + Math.max(p.value, 0), 0);
  const picked = slices.find((s) => s.key === sel?.key);
  const R = 50, r = 29, SIZE = 176;
  let acc = 0;
  const pt = (ratio: number, rad: number) => {
    const a = -ratio * 2 * Math.PI;
    return `${50 + rad * Math.cos(a)} ${50 + rad * Math.sin(a)}`;
  };
  const pos = slices.filter((s) => s.value > 0);
  // Dito sull'anello: lo spicchio sotto il dito, trovato dall'angolo.
  const scrub = useScrub((px, py) => {
    const dx = px - SIZE / 2, dyy = py - SIZE / 2, dist = Math.hypot(dx, dyy);
    if (dist < (SIZE / 2) * (r / R) || dist > SIZE / 2 || total <= 0) return;
    const ratio = ((-Math.atan2(dyy, dx) / (2 * Math.PI)) + 1) % 1;
    let cum = 0;
    for (const s of pos) {
      cum += s.value / total;
      if (ratio <= cum) return setSel({ key: s.key, x: px, y: py });
    }
  });
  // Al tocco di uno spicchio: etichetta sopra il suo centro.
  const centre = (key: string) => {
    let from = 0;
    for (const s of pos) {
      const to = from + s.value / total;
      if (s.key === key) {
        const a = -((from + to) / 2) * 2 * Math.PI, rr = ((R + r) / 2 / 100) * SIZE;
        return { x: SIZE / 2 + rr * Math.cos(a), y: SIZE / 2 + rr * Math.sin(a) };
      }
      from = to;
    }
    return { x: SIZE / 2, y: SIZE / 2 };
  };
  const at = picked ? (sel?.x !== undefined && sel.y !== undefined ? { x: sel.x, y: sel.y } : centre(picked.key)) : null;
  return (
    <View style={{ gap: 12, alignItems: "center" }}>
      <GestureDetector gesture={scrub}>
      <View collapsable={false} style={{ width: SIZE, height: SIZE }}>
      <Bubble
        tip={picked && at ? { ...at, text: `${picked.label} · ${money(picked.value)} · ${total > 0 ? Math.round((picked.value / total) * 100) : 0}%` } : null}
        w={SIZE}
      />
      <Svg width={SIZE} height={SIZE} viewBox="0 0 100 100" accessibilityElementsHidden>
        {pos.map((s) => {
          const from = acc / total;
          acc += s.value;
          const to = acc / total;
          const big = to - from > 0.5 ? 1 : 0;
          const d = pos.length === 1
            ? `M 50 ${50 - R} A ${R} ${R} 0 1 1 49.99 ${50 - R} L 49.99 ${50 - r} A ${r} ${r} 0 1 0 50 ${50 - r} Z`
            : `M ${pt(from, R)} A ${R} ${R} 0 ${big} 0 ${pt(to, R)} L ${pt(to, r)} A ${r} ${r} 0 ${big} 1 ${pt(from, r)} Z`;
          return <Path key={s.key} d={d} fill={s.color} stroke={t.card} strokeWidth={1.2} onPress={() => setSel(sel?.key === s.key ? null : { key: s.key })} />;
        })}
      </Svg>
      </View>
      </GestureDetector>
      <View style={{ alignSelf: "stretch" }}>
        {slices.map((s) => (
          <Pressable
            key={s.key} disabled={!onPress} onPress={() => onPress?.(s.key)} accessibilityRole={onPress ? "button" : undefined}
            style={({ pressed }) => ({
              flexDirection: "row", alignItems: "center", gap: 8, minHeight: 36, paddingHorizontal: 4,
              borderRadius: tokens.radius.lg, backgroundColor: pressed && onPress ? alpha(t.soft, 0.6) : "transparent",
            })}
          >
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: s.color }} />
            <Txt size="sm" style={{ flex: 1 }} numberOfLines={1}>{s.label}</Txt>
            <Txt size="sm" style={{ fontVariant: ["tabular-nums"] }}>{money(s.value)}</Txt>
            <Txt size="xs" tone="muted" style={{ width: 48, textAlign: "right" }}>
              {total > 0 ? `${Math.round((s.value / total) * 100)}%` : ""}
            </Txt>
          </Pressable>
        ))}
      </View>
      {hint ? <Txt size={12} tone="muted" style={{ alignSelf: "flex-start" }}>{hint}</Txt> : null}
    </View>
  );
}

/** Classifica (BarList della web): nome e importo, barra h-2, dettaglio; "Mostra tutti (N)" oltre `limit`. */
export function RankBars({
  rows, onPress, limit = 10, color,
}: {
  rows: { key: string; label: string; value: number; detail: string; color?: string }[];
  onPress?: (key: string) => void; limit?: number; color?: string;
}) {
  return (
    <BarList
      limit={limit} onSelect={onPress}
      rows={rows.map((r) => ({ key: r.key, label: r.label, value: r.value, detail: r.detail, color: r.color ?? color }))}
    />
  );
}

type FlowNode = { name: string; kind: "store" | "category"; category?: string; store?: string };
export type FlowData = { nodes: FlowNode[]; links: { source: number; target: number; value: number }[] };

/**
 * Flusso della spesa (SpendingFlow): negozi a sinistra, categorie a destra, nastri larghi quanto la
 * spesa. Altezza max(260, min(520, righe × 48)), larghezza min 576 con scroll orizzontale, margini
 * 170, nodi 10 r3, etichette 12 semibold + importo muted a 6. Al tocco di un nodo gli altri nastri
 * scendono a .08 (200ms) e gli altri nodi a .35, come l'hover della web.
 */
export function Sankey({
  flow, colorOf, categoryLabel,
}: { flow: FlowData; colorOf: (node: FlowNode) => string; categoryLabel: (category: string) => string }) {
  const t = useTheme();
  const [w, onLayout] = useWidth();
  const [hot, setHot] = useState<string | null>(null);
  const key = (n: FlowNode) => `${n.kind}:${n.name}`;
  const name = (n: FlowNode) => {
    const s = n.kind === "category" && n.category ? categoryLabel(n.category) : n.name;
    return s.length > 18 ? `${s.slice(0, 17)}…` : s;
  };
  const stores = flow.nodes.filter((n) => n.kind === "store");
  const cats = flow.nodes.filter((n) => n.kind === "category");
  const value = new Map<number, number>();
  flow.links.forEach((l) => {
    value.set(l.source, (value.get(l.source) ?? 0) + l.value);
    value.set(l.target, (value.get(l.target) ?? 0) + l.value);
  });
  const H = Math.max(260, Math.min(520, Math.max(stores.length, cats.length) * 48));
  const W = Math.max(576, w);
  const M = 170, NODE = 10, PAD = 14, TOP = 8;
  // Un'unica scala per entrambe le colonne, così i nastri entrano ed escono con la stessa larghezza.
  const colTotal = (kind: "store" | "category") =>
    flow.nodes.reduce((s, n, i) => s + (n.kind === kind ? (value.get(i) ?? 0) : 0), 0);
  const avail = (count: number) => H - 2 * TOP - PAD * Math.max(count - 1, 0);
  const scale = Math.min(avail(stores.length) / (colTotal("store") || 1), avail(cats.length) / (colTotal("category") || 1));
  const pos = new Map<number, { y: number; h: number }>();
  for (const kind of ["store", "category"] as const) {
    let y = TOP;
    flow.nodes.forEach((n, i) => {
      if (n.kind !== kind) return;
      const h = Math.max((value.get(i) ?? 0) * scale, 0);
      pos.set(i, { y, h });
      y += h + PAD;
    });
  }
  const xL = M, xR = W - M - NODE;
  const outCur = new Map<number, number>(), inCur = new Map<number, number>();
  const links = [...flow.links].sort((a, b) => b.value - a.value);
  return (
    <View onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel="Flusso della spesa dai negozi alle categorie">
      <ScrollView horizontal overScrollMode="never" showsHorizontalScrollIndicator={false}>
        <Svg width={W} height={H}>
          <Defs>
            {links.map((l, i) => (
              <LinearGradient key={i} id={`sk${i}`} gradientUnits="userSpaceOnUse" x1={xL + NODE} x2={xR} y1={0} y2={0}>
                <Stop offset="0" stopColor={colorOf(flow.nodes[l.source]!)} />
                <Stop offset="1" stopColor={colorOf(flow.nodes[l.target]!)} />
              </LinearGradient>
            ))}
          </Defs>
          {links.map((l, i) => {
            const s = flow.nodes[l.source]!, d = flow.nodes[l.target]!;
            const a = pos.get(l.source)!, b = pos.get(l.target)!, lw = Math.max(l.value * scale, 1);
            const ya = a.y + (outCur.get(l.source) ?? 0) + lw / 2, yb = b.y + (inCur.get(l.target) ?? 0) + lw / 2;
            outCur.set(l.source, (outCur.get(l.source) ?? 0) + lw);
            inCur.set(l.target, (inCur.get(l.target) ?? 0) + lw);
            const x0 = xL + NODE, x1 = xR, mx = (x0 + x1) / 2;
            const active = hot === null || hot === key(s) || hot === key(d);
            return (
              <SankeyLink
                key={i} active={active}
                d={`M${x0},${ya} C${mx},${ya} ${mx},${yb} ${x1},${yb}`} stroke={`url(#sk${i})`} width={lw}
              />
            );
          })}
          {flow.nodes.map((n, i) => {
            const p = pos.get(i)!, left = n.kind === "store";
            const x = left ? xL : xR, dim = hot !== null && hot !== key(n);
            return (
              <G key={key(n)} onPress={() => setHot(hot === key(n) ? null : key(n))}>
                <Rect x={x} y={p.y} width={NODE} height={Math.max(p.h, 2)} rx={3} fill={colorOf(n)} opacity={dim ? 0.35 : 1} />
                <SvgText
                  x={left ? x - 8 : x + NODE + 8} y={p.y + p.h / 2 + 4} fontSize={12} fontFamily="sans-serif"
                  textAnchor={left ? "end" : "start"} fill={t.foreground} opacity={dim ? 0.4 : 1}
                >
                  <TSpan fontWeight="600">{name(n)}</TSpan>
                  <TSpan dx={6} fill={t.mutedForeground}>{formatCompactCurrency(value.get(i) ?? 0)}</TSpan>
                </SvgText>
              </G>
            );
          })}
        </Svg>
      </ScrollView>
    </View>
  );
}

/** Nastro del Sankey: stroke-opacity .45 → .08 con transizione di 200ms (`transition-[stroke-opacity]`). */
const AnimatedPath = Animated.createAnimatedComponent(Path);
function SankeyLink({ d, stroke, width, active }: { d: string; stroke: string; width: number; active: boolean }) {
  const o = useSharedValue(active ? 0.45 : 0.08);
  useEffect(() => { o.value = withTiming(active ? 0.45 : 0.08, { duration: DURATION.slow, easing: EASING.css }); }, [active, o]);
  const props = useAnimatedProps(() => ({ strokeOpacity: o.value }));
  return <AnimatedPath d={d} fill="none" stroke={stroke} strokeWidth={Math.max(width, 1)} animatedProps={props} />;
}

const SHORT_WEEKDAYS = ["L", "M", "M", "G", "V", "S", "D"];

/** Colore di un livello 0–4 (LEVEL_BG della web): chart-1 sempre più pieno sul velo del testo. */
const levelFill = (t: Theme, level: number) => {
  const empty = alpha(t.foreground, 0.08);
  return level === 0 ? empty : level === 4 ? t.chart1 : mixOklab(t.chart1, mixOklab(t.foreground, t.card, 0.08), [0, 0.3, 0.55, 0.8][level]!);
};

/** Casella del calendario: al tocco scala a 1,12 con anello card + chart-1 (`.dash-cell:hover`, 150ms). */
function CalendarCell({ children, style, label }: { children?: ReactNode; style: object; label: string }) {
  const t = useTheme();
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable accessibilityLabel={label} onPressIn={() => setPressed(true)} onPressOut={() => setPressed(false)} style={{ zIndex: pressed ? 1 : 0 }}>
      <Animated.View
        style={[
          style,
          {
            transform: [{ scale: pressed ? 1.12 : 1 }],
            boxShadow: pressed ? `0 0 0 2px ${t.card}, 0 0 0 4px ${t.chart1}` : "0 0 0 0 transparent",
            transitionProperty: ["transform", "boxShadow"], transitionDuration: DURATION.base, transitionTimingFunction: CSS_EASING.css,
          },
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}

/**
 * Calendario della spesa (SpendingCalendar): fino a 6 settimane una griglia 7 colonne (gap 6, celle
 * quadrate r8 min 32, numero 10), oltre una striscia di settimane in colonne (celle r3) da scorrere.
 * Sotto la legenda e il ritmo settimanale.
 */
export function Heatmap({ daily, from, to }: { daily: Map<string, number>; from: string; to: string }) {
  const t = useTheme();
  const { weeks, max } = spendingCalendar(daily, from, to);
  const label = (c: { day: string; amount: number }) => `${formatShortDay(c.day)}: ${c.amount > 0 ? money(c.amount) : "nessuna spesa"}`;
  const rhythm = weekdayRhythm(daily);
  const means = rhythm.map((r) => (r.days > 0 ? r.total / r.days : 0));
  const top = Math.max(...means);
  return (
    <View style={{ gap: 12 }}>
      {weeks.length <= 6 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 6, rowGap: 6 }}>
          {SHORT_WEEKDAYS.map((d, i) => (
            <View key={i} style={{ width: "12%", flexGrow: 1, alignItems: "center" }}>
              <Txt size="xs" tone="muted">{d}</Txt>
            </View>
          ))}
          {weeks.flat().map((c) => {
            const level = intensity(c.amount, max);
            return (
              <View key={c.day} style={{ width: "12%", flexGrow: 1, opacity: c.inRange ? 1 : 0 }}>
                <CalendarCell
                  label={label(c)}
                  style={{
                    minHeight: 32, aspectRatio: 1, borderRadius: tokens.radius.md, padding: 4,
                    backgroundColor: levelFill(t, level),
                  }}
                >
                  <Txt size={10} style={{ lineHeight: 10, color: level >= 3 ? t.brandForeground : t.mutedForeground }}>
                    {Number(c.day.slice(8))}
                  </Txt>
                </CalendarCell>
              </View>
            );
          })}
        </View>
      ) : (
        <ScrollView horizontal overScrollMode="never" showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: "row", gap: 3 }}>
            {weeks.map((week) => (
              <View key={week[0]!.day} style={{ width: 10, gap: 3 }}>
                {week.map((c) => (
                  <View key={c.day} style={{ opacity: c.inRange ? 1 : 0 }}>
                    <CalendarCell
                      label={label(c)}
                      style={{ aspectRatio: 1, width: "100%", borderRadius: 3, backgroundColor: levelFill(t, intensity(c.amount, max)) }}
                    />
                  </View>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      )}
      <View style={{ flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "flex-end" }}>
        <Txt size="xs" tone="muted">Meno</Txt>
        {[0, 1, 2, 3, 4].map((l) => (
          <View key={l} style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: levelFill(t, l) }} />
        ))}
        <Txt size="xs" tone="muted">Di più</Txt>
      </View>
      <View style={{ gap: 8 }}>
        <Txt size="xs" weight="medium" tone="muted">Media per giorno della settimana</Txt>
        <View style={{ flexDirection: "row", gap: 6, alignItems: "flex-end" }}>
          {means.map((mean, i) => (
            <View key={i} style={{ flex: 1, alignItems: "center", gap: 4 }}>
              <Txt size={10} tone="muted" style={{ fontVariant: ["tabular-nums"] }}>{mean > 0 ? formatCompactCurrency(mean) : "–"}</Txt>
              <Animated.View
                style={{
                  width: "100%", borderRadius: tokens.radius.md, height: top > 0 ? Math.max(4, (mean / top) * 64) : 4,
                  backgroundColor: mean === top && mean > 0 ? t.chart1 : t.chart2, opacity: mean === top ? 1 : 0.7,
                  transformOrigin: "bottom",
                  animationName: { from: { transform: [{ scaleY: 0 }] } }, animationDuration: DURATION.enter700,
                  animationTimingFunction: CSS_EASING.dash, animationFillMode: "both",
                }}
              />
              <Txt size="xs" tone="muted">{SHORT_WEEKDAYS[i]}</Txt>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

/**
 * Storico: Field + Select (NativeSelect della web) con la voce "tutti" (`allLabel`, valore
 * vuoto → null) in testa, salvo `noAll`. `look` come `Select` ("form" salvo diversa indicazione).
 */
export function SelectField({
  label, value, options, allLabel, onChange, noAll, look,
}: {
  label: string; value: string | null; options: { value: string; label: string }[];
  allLabel: string; onChange: (value: string | null) => void; noAll?: boolean; look?: ComponentProps<typeof Select>["look"];
}) {
  const all = noAll ? options : [{ value: "", label: allLabel }, ...options];
  return (
    <Field label={label} labelStyle={{ lineHeight: 20 }}>
      {(c) => <Select {...c} look={look} value={value ?? ""} options={all} onChange={(v) => onChange(v || null)} />}
    </Field>
  );
}

// ---------------------------------------------------------------- PeriodPicker

const QUICK = [1, 3, 6, 12] as const;
const QUICK_LABEL: Record<number, string> = { 1: "1 mese", 3: "3 mesi", 6: "6 mesi", 12: "1 anno" };
const SNAP = { duration: DURATION.enter500, easing: EASING.period } as const;
const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const monthName = (key: string) =>
  new Intl.DateTimeFormat("it-IT", { month: "long", timeZone: "UTC" }).format(new Date(`${key}-01T00:00:00Z`));
const monthEnd = (month: string) => addDays(`${addMonths(month, 1)}-01`, -1);

/** "Marzo – luglio 2026", "Novembre 2025 – marzo 2026" o "Ottobre 2026". */
function monthsSummary(from: string, to: string) {
  if (from === to) return formatPeriodKey(to);
  if (from.slice(0, 4) === to.slice(0, 4)) return `${monthName(from)} – ${formatPeriodKey(to)}`;
  return `${formatPeriodKey(from)} – ${formatPeriodKey(to)}`;
}

/** Cursore a due maniglie sui mesi dell'ultimo anno (Slider della web): trascinamento continuo, aggancio al mese. */
function PeriodSlider({
  months, start, end, outside, onCommit,
}: { months: string[]; start: number; end: number; outside: boolean; onCommit: (start: number, end: number) => void }) {
  const t = useTheme();
  const LAST = months.length - 1;
  const [trackW, setTrackW] = useState(0);
  const p0 = useSharedValue(start), p1 = useSharedValue(end), dragging = useSharedValue(0);
  const [live, setLive] = useState<[number, number] | null>(null);
  const grab = useRef<{ which: 0 | 1; from: number } | null>(null);
  const shown: [number, number] = live ?? [start, end];
  useEffect(() => {
    if (live) return;
    p0.value = withTiming(start, SNAP);
    p1.value = withTiming(end, SNAP);
  }, [start, end, live, p0, p1]);
  const unit = trackW / LAST;
  const thumb = (which: 0 | 1) => {
    const mine = which === 0 ? p0 : p1;
    return usePanGesture({
      runOnJS: true, activeOffsetX: [-4, 4], failOffsetY: [-40, 40],
      onActivate: () => { grab.current = { which, from: mine.value }; dragging.value = withTiming(1, SNAP); },
      onUpdate: (e) => {
        const g = grab.current;
        if (!g || unit <= 0) return;
        const v = Math.min(LAST, Math.max(0, g.from + e.translationX / unit));
        if (which === 0) { p0.value = v; if (v > p1.value) p1.value = v; } else { p1.value = v; if (v < p0.value) p0.value = v; }
        const next: [number, number] = [Math.round(p0.value), Math.round(p1.value)];
        setLive((prev) => (prev && prev[0] === next[0] && prev[1] === next[1] ? prev : next));
      },
      onFinalize: () => {
        if (!grab.current) return;
        grab.current = null;
        dragging.value = withTiming(0, SNAP);
        const s = Math.round(p0.value), e = Math.round(p1.value);
        p0.value = withTiming(s, SNAP);
        p1.value = withTiming(e, SNAP);
        setLive(null);
        onCommit(s, e);
      },
    });
  };
  const g0 = thumb(0), g1 = thumb(1);
  const inRange = (i: number) => !outside && i >= shown[0] && i <= shown[1];
  const indicator = useAnimatedStyle(() => ({ left: (p0.value / LAST) * trackW, width: ((p1.value - p0.value) / LAST) * trackW }));
  const thumbStyle = (v: { value: number }) =>
    useAnimatedStyle(() => ({
      left: (v.value / LAST) * trackW - 22,
      transform: [{ scale: 1 + 0.1 * dragging.value }],
    }));
  const s0 = thumbStyle(p0), s1 = thumbStyle(p1);
  // Ombra del cursore (statica) e sollevata durante il trascinamento.
  const rest = "0 0.5px 4px rgba(0,0,0,0.12), 0 6px 13px rgba(0,0,0,0.12), 0 0 0 0.5px rgba(0,0,0,0.06)";
  const lifted = "0 2px 8px rgba(0,0,0,0.16), 0 12px 24px rgba(0,0,0,0.16)";
  const knob = (style: object, g: PanGesture, label: string, index: 0 | 1) => (
    <GestureDetector gesture={g}>
      <Animated.View
        accessible accessibilityRole="adjustable" accessibilityLabel={label}
        accessibilityValue={{ text: upper(formatPeriodKey(months[index === 0 ? start : end]!)) }}
        style={[{ position: "absolute", top: -19, width: 44, height: 44, alignItems: "center", justifyContent: "center" }, style]}
      >
        <View
          style={{
            width: 28, height: 28, borderRadius: tokens.radius.full, backgroundColor: tokens.palette.white,
            boxShadow: live ? lifted : rest,
          }}
        />
      </Animated.View>
    </GestureDetector>
  );
  return (
    <View style={{ gap: 12 }}>
      <View style={{ height: 44, paddingHorizontal: 14, justifyContent: "center" }}>
        <View
          onLayout={(e) => setTrackW(e.nativeEvent.layout.width)}
          style={{ height: 6, borderRadius: tokens.radius.full, backgroundColor: alpha(t.foreground, 0.1), justifyContent: "center" }}
        >
          {trackW > 0 ? (
            <>
              {months.map((key, i) => (
                <Animated.View
                  key={key}
                  style={{
                    position: "absolute", left: (i / LAST) * trackW - 2, top: 1, width: 4, height: 4, zIndex: 1,
                    borderRadius: tokens.radius.full,
                    backgroundColor: inRange(i) ? alpha(tokens.palette.white, 0.7) : alpha(t.foreground, 0.2),
                    transitionProperty: "backgroundColor", transitionDuration: DURATION.colors300,
                  }}
                />
              ))}
              <Animated.View
                style={[
                  {
                    position: "absolute", top: 0, height: 6, borderRadius: tokens.radius.full,
                    ...(outside
                      ? { backgroundColor: alpha(t.foreground, 0.2) }
                      : {
                          backgroundImage: `linear-gradient(to right, ${tokens.palette.amber400}, ${tokens.palette.orange500})`,
                          // shadow-[0_0_12px_-2px_rgb(245_158_11/0.6)] della web (amber-500 di Tailwind v3)
                          boxShadow: "0 0 12px -2px rgba(245,158,11,0.6)",
                        }),
                  },
                  indicator,
                ]}
              />
              {knob(s0, g0, "Mese iniziale", 0)}
              {knob(s1, g1, "Mese finale", 1)}
            </>
          ) : null}
        </View>
      </View>
      <View style={{ marginHorizontal: 14, height: 16 }}>
        {trackW > 0
          ? months.map((key, i) =>
              i === 0 || i === LAST || i === Math.ceil(LAST / 2) ? (
                <View key={key} style={{ position: "absolute", top: 0, left: (i / LAST) * trackW - 40, width: 80, alignItems: "center" }}>
                  <Txt
                    size="xs" weight={inRange(i) ? "medium" : "normal"} numberOfLines={1}
                    style={{ color: inRange(i) ? t.foreground : t.mutedForeground }}
                  >
                    {formatPeriodKey(key, "short")}
                  </Txt>
                </View>
              ) : null,
            )
          : null}
      </View>
    </View>
  );
}

/** Selettore del periodo della dashboard (PeriodPicker): scorciatoie, slider sui mesi e date esatte. */
export function PeriodPicker({
  months, from, to, onChange,
}: { months: string[]; from: string; to: string; onChange: (from: string, to: string) => void }) {
  const t = useTheme();
  const LAST = months.length - 1;
  const startIdx = from.endsWith("-01") ? months.indexOf(from.slice(0, 7)) : -1;
  const endIdx = to === monthEnd(to.slice(0, 7)) ? months.indexOf(to.slice(0, 7)) : -1;
  const outside = startIdx < 0 || endIdx < 0 || startIdx > endIdx;
  const invalid = from > to;
  const [start, end] = outside ? [0, LAST] : [startIdx, endIdx];
  const count = end - start + 1;
  const quick = outside ? -1 : QUICK.findIndex((n) => end === LAST && count === n);
  const commit = (s: number, e: number) => onChange(`${months[s]}-01`, monthEnd(months[e]!));
  const summary = outside
    ? from && to && !invalid ? formatDayRange(from, to) : "Date personalizzate"
    : monthsSummary(months[start]!, months[end]!);
  const [groupW, setGroupW] = useState(0);
  const cell = (groupW - 8) / 4;
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: withTiming(Math.max(quick, 0) * cell, SNAP) }], opacity: withTiming(quick === -1 ? 0 : 1, SNAP) }), [quick, cell]);
  return (
    <View
      style={{
        backgroundColor: alpha(t.card, 0.8), borderWidth: 1, borderColor: t.border, borderRadius: tokens.radius["3xl"],
        padding: 20, gap: 20,
        boxShadow: "0 1px 2px rgba(0,0,0,0.04), 0 8px 24px -12px rgba(0,0,0,0.12)",
      }}
    >
      <View style={{ gap: 16 }}>
        <View style={{ gap: 2 }}>
          <Txt size="xs" weight="medium" tone="muted" tracking="wide" style={{ textTransform: "uppercase" }}>Periodo</Txt>
          <Txt size="2xl" weight="semibold" tracking="tight" numberOfLines={1} style={{ textTransform: "none" }}>{upper(summary)}</Txt>
          <Txt size="sm" tone="muted" style={{ fontVariant: ["tabular-nums"] }}>
            {outside ? "Date personalizzate · sposta i cursori per tornare ai mesi" : count === 1 ? "1 mese" : `${count} mesi`}
          </Txt>
        </View>
        <View
          accessibilityRole="radiogroup" accessibilityLabel="Scorciatoie del periodo"
          onLayout={(e) => setGroupW(e.nativeEvent.layout.width)}
          style={{ flexDirection: "row", backgroundColor: t.soft, borderRadius: tokens.radius.full, padding: 4 }}
        >
          {groupW > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                {
                  position: "absolute", top: 4, bottom: 4, left: 4, width: cell, borderRadius: tokens.radius.full,
                  backgroundColor: t.background, boxShadow: "0 1px 3px rgba(0,0,0,0.12), 0 0 0 0.5px rgba(0,0,0,0.04)",
                },
                pill,
              ]}
            />
          ) : null}
          {QUICK.map((n, i) => (
            <Pressable
              key={n} accessibilityRole="button" accessibilityState={{ selected: quick === i }}
              onPress={() => commit(LAST - n + 1, LAST)}
              style={{ flex: 1, height: 36, paddingHorizontal: 12, alignItems: "center", justifyContent: "center" }}
            >
              <Txt
                size="sm" weight="medium" numberOfLines={1}
                style={{ color: quick === i ? t.foreground : t.mutedForeground }}
              >
                {QUICK_LABEL[n]}
              </Txt>
            </Pressable>
          ))}
        </View>
      </View>
      <PeriodSlider months={months} start={start} end={end} outside={outside} onCommit={commit} />
      <View style={{ borderTopWidth: 1, borderTopColor: t.border, paddingTop: 16, gap: 12 }}>
        <Txt size="sm" tone="muted">Oppure scegli le date esatte, anche oltre l'ultimo anno.</Txt>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <DateField label="Dal" look="muted" value={from} onChange={(v) => onChange(v, to)} style={{ flex: 1 }} />
          <DateField
            label="Al" look="muted" value={to} onChange={(v) => onChange(from, v)} style={{ flex: 1 }}
            error={invalid ? "La data finale è prima di quella iniziale." : null}
          />
        </View>
      </View>
    </View>
  );
}

/** Rampa dei livelli di evitabilità del sito (--avoid-*). */

/** Barra orizzontale divisa in segmenti, uno per livello. */
export function StackedBar({ parts }: { parts: { value: number; color: string; opacity?: number }[] }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  return (
    <View style={{ flexDirection: "row", height: 18, borderRadius: 9, overflow: "hidden", gap: 2 }}>
      {parts.filter((p) => p.value > 0).map((p, i) => (
        <View key={i} style={{ flex: p.value / total, backgroundColor: p.color, opacity: p.opacity ?? 1 }} />
      ))}
    </View>
  );
}

/** Chip di legenda: puntino e importo. */
export function Chip({ color, label, value, opacity }: { color: string; label: string; value: string; opacity?: number }) {
  const t = useTheme();
  return (
    <View
      style={{
        flexDirection: "row", gap: 8, alignItems: "center", borderWidth: 1, borderColor: t.border,
        borderRadius: tokens.radius.md, paddingHorizontal: 12, height: 36, backgroundColor: t.card,
      }}
    >
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: color, opacity }} />
      <Txt size="xs">{label}</Txt>
      <Txt size="xs" tone="muted" style={{ fontVariant: ["tabular-nums"] }}>{value}</Txt>
    </View>
  );
}

/** Frequenza d'acquisto (x) × prezzo medio (y); l'area della bolla (60–600) è la spesa totale. h-64. */
export function Scatter({
  points, formatPrice = money,
}: {
  points: { x: number; y: number; size: number; label: string; color: string }[];
  formatPrice?: (v: number) => string;
}) {
  const t = useTheme();
  const [sel, setSel] = useState<number | null>(null);
  const [w, onLayout] = useWidth();
  const H = 256, L = 56, R = 16, T = 8, B = 46;
  const xMax = Math.max(...points.map((p) => p.x)) + 1;
  const yTicks = niceTicks(Math.ceil(Math.max(...points.map((p) => p.y), 0) * 1.2));
  const yTop = yTicks[yTicks.length - 1] || 1;
  const sMax = Math.max(...points.map((p) => p.size), 0.01);
  const x = (v: number) => L + (v / xMax) * (w - L - R);
  const y = (v: number) => T + (H - T - B) * (1 - v / yTop);
  const bottom = H - B;
  const radius = (size: number) => Math.sqrt((60 + (540 * size) / sMax) / Math.PI);
  const near = (px: number, py: number) => {
    let best = -1, bd = 36;
    points.forEach((p, i) => {
      const dd = Math.hypot(x(p.x) - px, y(p.y) - py);
      if (dd < bd) { bd = dd; best = i; }
    });
    return best;
  };
  const scrub = useScrub((px, py) => { const i = near(px, py); if (i >= 0) setSel(i); });
  const xTicks = Array.from({ length: xMax + 1 }, (_, i) => i);
  const sp = sel !== null ? points[sel] : undefined;
  return (
    <View onLayout={onLayout} style={{ height: H }}>
      <GestureDetector gesture={scrub}>
        <View collapsable={false} style={{ height: H }}>
          {w > 0 ? (
            <>
              <Svg width={w} height={H}>
                <GridLines ys={yTicks.map(y)} x1={L} x2={w - R} />
                {xTicks.map((v) => <SvgLine key={v} x1={x(v)} x2={x(v)} y1={T} y2={bottom} stroke={t.border} />)}
                <YAxisLabels ticks={yTicks} y={y} format={compact} />
                <XAxisLabels axisLine x1={L} x2={w - R} top={bottom} items={xTicks.map((v) => ({ x: x(v), label: String(v) }))} />
                <SvgText x={(L + w - R) / 2} y={H - 8} fontSize={12} fontFamily="sans-serif" fill={t.mutedForeground} textAnchor="middle">Acquisti</SvgText>
                {points.map((p, i) => (
                  <Circle
                    key={i} cx={x(p.x)} cy={y(p.y)} r={radius(p.size)} fill={p.color} fillOpacity={0.75}
                    stroke={t.card} strokeWidth={2} onPress={() => setSel(sel === i ? null : i)}
                  />
                ))}
              </Svg>
              <ChartTooltip
                point={sp ? { x: x(sp.x), y: y(sp.y) } : null}
                area={{ x: L, y: T, width: w - L - R, height: bottom - T }}
                label={sp?.label ?? ""}
                items={sp ? [
                  { name: "Acquisti", value: formatNumber(sp.x, 0), color: t.popoverForeground },
                  { name: "Prezzo medio", value: formatPrice(sp.y), color: t.popoverForeground },
                  { name: "Spesa totale", value: money(sp.size), color: t.popoverForeground },
                ] : []}
              />
            </>
          ) : null}
        </View>
      </GestureDetector>
    </View>
  );
}

/** Quadrante a semicerchio dell'inflazione (200×112, tratto 14): zero in alto, rincari a destra. */
const AnimatedGaugePath = Animated.createAnimatedComponent(Path);
export function Gauge({ rate }: { rate: number }) {
  const t = useTheme();
  const clamped = Math.max(-10, Math.min(10, rate));
  const angle = (clamped / 10) * 90;
  const color = rate > 0.05 ? t.increase : rate < -0.05 ? t.saving : t.mutedForeground;
  const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const ex = 100 + 80 * Math.cos(rad(angle)), ey = 100 + 80 * Math.sin(rad(angle));
  // dash-draw: stroke-dashoffset da 260 a 0 in 1s (.2,.8,.2,1).
  const off = useSharedValue(260);
  useEffect(() => { off.value = 260; off.value = withTiming(0, { duration: DURATION.s1000, easing: EASING.dash }); }, [angle, off]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: off.value }));
  return (
    <Svg width={200} height={112} viewBox="0 0 200 112" accessibilityElementsHidden>
      <Path d="M20,100 A80,80 0 0 1 180,100" fill="none" stroke={t.soft} strokeWidth={14} strokeLinecap="round" />
      {Math.abs(angle) > 0.5 ? (
        <AnimatedGaugePath
          d={`M100,20 A80,80 0 0 ${angle > 0 ? 1 : 0} ${ex},${ey}`} fill="none" stroke={color} strokeWidth={14}
          strokeLinecap="round" strokeDasharray={260} animatedProps={props}
        />
      ) : null}
      <SvgLine x1={100} y1={12} x2={100} y2={28} stroke={t.border} strokeWidth={2} />
      <Circle cx={ex} cy={ey} r={9} fill={t.card} stroke={color} strokeWidth={4} />
    </Svg>
  );
}

/** Andamento del prezzo (LineChart h-64, margini 8/16/0/0, punti r4 con anello card, una linea per negozio). */
export function MultiLine({
  series, label, formatPrice = money,
}: {
  series: { name: string; color: string; points: { day: string; value: number }[] }[];
  label: string;
  formatPrice?: (v: number) => string;
}) {
  const t = useTheme();
  const [w, onLayout] = useWidth();
  const [sel, setSel] = useState<{ name: string; day: string } | null>(null);
  const H = 256, L = 56, R = 16, T = 8, B = 30;
  const all = series.flatMap((s) => s.points);
  const days = [...new Set(all.map((p) => p.day))].sort();
  const lo0 = Math.min(...all.map((p) => p.value)), hi0 = Math.max(...all.map((p) => p.value));
  const ticks = niceTicks(hi0, lo0);
  const lo = ticks[0]!, hi = ticks[ticks.length - 1]!;
  const x = (d: string) => L + (days.length <= 1 ? (w - L - R) / 2 : (days.indexOf(d) / (days.length - 1)) * (w - L - R));
  const y = (v: number) => T + (H - T - B) * (1 - (hi === lo ? 0.5 : (v - lo) / (hi - lo)));
  const bottom = H - B;
  const nearest = (px: number, py: number) => {
    let best: { name: string; day: string } | null = null, bd = Infinity;
    series.forEach((se) => se.points.forEach((p) => {
      const dd = Math.hypot(x(p.day) - px, y(p.value) - py);
      if (dd < bd) { bd = dd; best = { name: se.name, day: p.day }; }
    }));
    return best;
  };
  const scrub = useScrub((px, py) => { const b = nearest(px, py); if (b) setSel(b); });
  const pt = sel ? series.find((s) => s.name === sel.name)?.points.find((p) => p.day === sel.day) : undefined;
  const step = Math.max(1, Math.ceil(days.length / Math.max(Math.floor((w - L - R) / 56), 1)));
  return (
    <View onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={label}>
      <GestureDetector gesture={scrub}>
        <View collapsable={false} style={{ height: H }}>
          {w > 0 ? (
            <>
              <Svg width={w} height={H}>
                <GridLines ys={ticks.map(y)} x1={L} x2={w - R} />
                <YAxisLabels ticks={ticks} y={y} format={compact} />
                <XAxisLabels
                  axisLine x1={L} x2={w - R} top={bottom}
                  items={days.flatMap((d, i) => (i % step === 0 ? [{ x: x(d), label: formatShortDay(d) }] : []))}
                />
                {series.map((s) => (
                  <G key={s.name}>
                    <Polyline points={s.points.map((p) => `${x(p.day)},${y(p.value)}`).join(" ")} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" />
                    {s.points.map((p) => {
                      const on = sel?.name === s.name && sel.day === p.day;
                      return (
                        <Circle
                          key={p.day} cx={x(p.day)} cy={y(p.value)} r={on ? 6 : 4} fill={s.color} stroke={t.card} strokeWidth={2}
                          onPress={() => setSel(on ? null : { name: s.name, day: p.day })}
                        />
                      );
                    })}
                  </G>
                ))}
              </Svg>
              <ChartTooltip
                point={sel && pt ? { x: x(sel.day), y: y(pt.value) } : null}
                area={{ x: L, y: T, width: w - L - R, height: bottom - T }}
                label={sel ? formatDate(`${sel.day}T12:00:00Z`) : ""}
                items={sel && pt ? [{ name: sel.name, value: formatPrice(pt.value), color: series.find((s) => s.name === sel.name)!.color }] : []}
              />
            </>
          ) : null}
        </View>
      </GestureDetector>
    </View>
  );
}
