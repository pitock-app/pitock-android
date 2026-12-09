import { Children, cloneElement, isValidElement, useState, type ReactElement, type ReactNode } from "react";
import { useRef } from "react";
import { Modal, PanResponder, Pressable, ScrollView, View, type LayoutChangeEvent } from "react-native";
import { GestureDetector, usePanGesture, type PanGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, {
  Circle, Defs, G, Line as SvgLine, LinearGradient, Path, Polyline, RadialGradient, Rect, Stop,
  Text as SvgText,
} from "react-native-svg";
import { money, percent } from "@/lib/format";
import { readLayout, saveLayout } from "@/lib/preferences";
import { Txt } from "./components";
import { Icon, type IconName } from "./icons";
import { RADIUS, useTheme, type Theme } from "./theme";

/** Importo compatto sugli assi: "2K €", "600 €". */
export const compact = (v: number) =>
  Math.abs(v) >= 1000 ? `${Math.round(v / 1000)}K €` : `${Math.round(v)} €`;

/** Stessi colori fissi per categoria del sito (CATEGORY_COLORS), nella variante del tema. */
const CATEGORIES = ["alimentari", "ristorazione", "carburante", "casa", "salute", "svago"];
export const categoryColor = (category: string, t: Theme) =>
  t.series[CATEGORIES.indexOf(category)] ?? t.muted;

function useWidth() {
  const [width, setWidth] = useState(0);
  return [width, (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width))] as const;
}

/** Tooltip come quello del sito: nome e valore, vicino al punto toccato o seguito col dito. */
type TipState = { x: number; y: number; text: string };
function Bubble({ tip, w }: { tip: TipState | null; w: number }) {
  const t = useTheme();
  if (!tip || w <= 0) return null;
  const bw = Math.min(240, w);
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute", top: Math.max(tip.y - 44, 0), left: Math.min(Math.max(tip.x - bw / 2, 0), w - bw),
        width: bw, alignItems: "center", zIndex: 5,
      }}
    >
      <View
        style={{
          paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: t.border,
          backgroundColor: t.card, maxWidth: bw,
        }}
      >
        <Txt size={13}>{tip.text}</Txt>
      </View>
    </View>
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

/** Una card ordinabile: segue il dito dopo una pressione lunga sulla maniglia, le altre si spostano. */
function DragSlot({ index, drag, children }: { index: number; drag: Drag; children: ReactElement<ChartCardProps> }) {
  const pan = usePanGesture({
    runOnJS: true, activateAfterLongPress: 250,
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
  const style = useAnimatedStyle(() => {
    const from = fromV.value, to = toV.value;
    if (from === index) {
      return { zIndex: 10, transform: [{ translateY: dyV.value }, { scale: 1.02 }], opacity: 0.95 };
    }
    let y = 0;
    if (from >= 0) {
      if (from < to && index > from && index <= to) y = -shiftV.value;
      else if (from > to && index >= to && index < from) y = shiftV.value;
    }
    return { zIndex: 0, transform: [{ translateY: withTiming(y, { duration: 150 }) }], opacity: 1 };
  });
  return (
    <Animated.View
      style={style}
      onLayout={(e: LayoutChangeEvent) => { drag.heights.current[index] = e.nativeEvent.layout.height; }}
    >
      {cloneElement(children, { gesture: pan })}
    </Animated.View>
  );
}

/** Titolo di gruppo: icona su fondo ambra, titolo e riga di spiegazione. */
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
    saveLayout({ ...readLayout(), order: merged });
  };
  const drag: Drag = { from, to, dy, shift, heights, drop };
  slots.forEach((slot, n) => {
    const title = sorted[n]!;
    const card = cards.find((c) => c.props.title === title)!;
    items[slot] = <DragSlot key={title} index={n} drag={drag}>{card}</DragSlot>;
  });
  return (
    <View style={{ gap: GAP }}>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
        <View
          style={{
            width: 36, height: 36, borderRadius: 12, backgroundColor: t.brandSoft,
            alignItems: "center", justifyContent: "center",
          }}
        >
          <Icon name={icon} size={18} color={t.warn} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt size={18} bold accessibilityRole="header">{title}</Txt>
          <Txt size={14} tone="muted">{description}</Txt>
        </View>
      </View>
      {items}
    </View>
  );
}

const Grip = ({ color }: { color: string }) => (
  <Svg width={14} height={18} viewBox="0 0 14 18">
    {[3, 9, 15].map((y) => [3, 11].map((x) => <Circle key={`${x}${y}`} cx={x} cy={y} r={1.4} fill={color} />))}
  </Svg>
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
  const [closed, setClosed] = useState(() => readLayout().closed.includes(title));
  const [rows, setRows] = useState(false);
  const toggle = () => {
    const layout = readLayout();
    saveLayout({ ...layout, closed: closed ? layout.closed.filter((x) => x !== title) : [...layout.closed, title] });
    setClosed(!closed);
  };
  return (
    <View
      style={{
        backgroundColor: t.card, borderColor: t.border, borderWidth: 1, borderRadius: RADIUS.card,
        padding: 16, gap: 12,
      }}
    >
      <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
        {/* Maniglia: tieni premuto e trascina per spostare la card nel gruppo. */}
        {gesture ? (
          <GestureDetector gesture={gesture}>
            <View
              accessible accessibilityLabel={`Sposta «${title}»`} accessibilityHint="Tieni premuto e trascina"
              style={{ padding: 8, margin: -8 }}
            >
              <Grip color={t.muted} />
            </View>
          </GestureDetector>
        ) : <Grip color={t.muted} />}
        <View style={{ flex: 1 }}>
          <Txt bold size={16}>{title}</Txt>
          {closed ? null : <Txt tone="muted" size={14}>{description}</Txt>}
        </View>
        <Pressable
          accessibilityRole="button" accessibilityLabel={`${closed ? "Apri" : "Chiudi"} «${title}»`}
          onPress={toggle} hitSlop={8}
          style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center", marginRight: -4 }}
        >
          <Txt tone="muted" size={18} style={{ transform: [{ rotate: closed ? "-90deg" : "0deg" }] }}>⌄</Txt>
        </Pressable>
      </View>
      {closed ? null : (
        <>
          {children}
          {table ? (
            <View>
              <Pressable onPress={() => setRows(!rows)} style={{ minHeight: 44, justifyContent: "center" }}>
                <Txt tone="muted" size={14}>{rows ? "▼" : "▶"}  Dati del grafico</Txt>
              </Pressable>
              {rows ? table : null}
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

/** Tabella dei dati sotto il grafico: prima colonna a sinistra, numeri a destra. */
export function DataRows({ rows }: { rows: string[][] }) {
  const t = useTheme();
  return (
    <View>
      {rows.map((r, i) => (
        <View
          key={i}
          style={{
            flexDirection: "row", gap: 12, paddingVertical: 6,
            borderBottomWidth: i === rows.length - 1 ? 0 : 1, borderBottomColor: t.border,
          }}
        >
          {r.map((cell, j) => (
            <Txt key={j} size={14} bold={i === 0} style={{ flex: j === 0 ? 1 : 0, textAlign: j === 0 ? "left" : "right" }}>
              {cell}
            </Txt>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Spesa del periodo: totale in grande, tre misure e andamento giorno per giorno a tutta larghezza. */
export function Hero({
  total, subtitle, items, series, labels,
}: {
  total: string; subtitle: string; series: number[]; labels?: string[];
  items: { icon: IconName; label: string; value: string }[];
}) {
  const t = useTheme();
  const [w, onLayout] = useWidth();
  const h = 96;
  const max = Math.max(...series, 0.01);
  const x = (i: number) => (i / Math.max(series.length - 1, 1)) * w;
  const y = (v: number) => 6 + (h - 8) * (1 - v / max);
  const [sel, setSel] = useState<number | null>(null);
  const scrub = useScrub((px) =>
    setSel(Math.min(Math.max(Math.round((px / Math.max(w, 1)) * (series.length - 1)), 0), series.length - 1)));
  // Curva morbida: punti medi come controlli, come la "monotone" del sito.
  const path = series.reduce((d, v, i) => {
    if (i === 0) return `M ${x(0)} ${y(v)}`;
    const mx = (x(i - 1) + x(i)) / 2;
    return `${d} C ${mx} ${y(series[i - 1]!)} ${mx} ${y(v)} ${x(i)} ${y(v)}`;
  }, "");
  return (
    <View
      style={{
        borderRadius: 18, borderWidth: 1, borderColor: t.border, backgroundColor: t.card,
        overflow: "hidden",
      }}
    >
      <Svg style={{ position: "absolute", top: 0, left: 0 }} width="100%" height={220}>
        <Defs>
          <RadialGradient id="hero" cx="0%" cy="0%" rx="100%" ry="100%" fx="0%" fy="0%">
            <Stop offset="0" stopColor={t.brand} stopOpacity={0.22} />
            <Stop offset="0.6" stopColor={t.brand} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height={220} fill="url(#hero)" />
      </Svg>
      <View style={{ padding: 20, gap: 16 }}>
        <View>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <Icon name="wallet" size={16} color={t.brand} />
            <Txt tone="muted" size={14} bold>Totale speso</Txt>
          </View>
          <Txt bold size={36} style={{ marginTop: 4 }}>{total}</Txt>
          <Txt tone="muted" size={14} style={{ marginTop: 6 }}>{subtitle}</Txt>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {items.map((it) => (
            <View
              key={it.label}
              style={{
                width: "48.5%", borderRadius: 14, borderWidth: 1, borderColor: t.border,
                backgroundColor: `${t.bg}99`, padding: 12, gap: 4,
              }}
            >
              <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                <Icon name={it.icon} size={14} color={t.muted} />
                <Txt size={12} tone="muted">{it.label}</Txt>
              </View>
              <Txt bold size={18}>{it.value}</Txt>
            </View>
          ))}
        </View>
      </View>
      {series.length > 1 ? (
        <GestureDetector gesture={scrub}>
        <View onLayout={onLayout} collapsable={false} style={{ height: h }}>
          <Bubble
            tip={sel !== null ? { x: x(sel), y: y(series[sel]!), text: `${labels?.[sel] ?? ""}${labels?.[sel] ? " · " : ""}${money(series[sel]!)}` } : null}
            w={w}
          />
          {w > 0 ? (
            <Svg width={w} height={h}>
              <Defs>
                <LinearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={t.brand} stopOpacity={0.45} />
                  <Stop offset="1" stopColor={t.brand} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Path d={`${path} L ${w} ${h} L 0 ${h} Z`} fill="url(#area)" />
              <Path d={path} fill="none" stroke={t.brand} strokeWidth={2} />
              {sel !== null ? (
                <G>
                  <SvgLine x1={x(sel)} x2={x(sel)} y1={0} y2={h} stroke={t.brand} strokeOpacity={0.4} />
                  <Circle cx={x(sel)} cy={y(series[sel]!)} r={4} fill={t.brand} stroke={t.card} strokeWidth={2} />
                </G>
              ) : null}
            </Svg>
          ) : null}
        </View>
        </GestureDetector>
      ) : null}
    </View>
  );
}

/** "Momenti del periodo": schede in fila da scorrere di lato. */
export function HighlightCard({
  icon, label, value, detail, tint,
}: { icon: IconName; label: string; value: string; detail?: string; tint?: string }) {
  const t = useTheme();
  return (
    <View
      style={{
        width: 208, borderRadius: 16, borderWidth: 1, borderColor: t.border,
        backgroundColor: t.card, padding: 16, gap: 8,
      }}
    >
      <View
        style={{
          width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center",
          backgroundColor: tint ?? t.brandSoft,
        }}
      >
        <Icon name={icon} size={18} color={t.warn} />
      </View>
      <View>
        <Txt size={13} tone="muted">{label}</Txt>
        <Txt bold size={18} numberOfLines={1}>{value}</Txt>
        {detail ? <Txt size={13} tone="muted" numberOfLines={1}>{detail}</Txt> : null}
      </View>
    </View>
  );
}

/** Legenda in riga: tratto pieno, tratteggiato o sottile. */
function Legend({ items }: { items: { label: string; color: string; dash?: boolean }[] }) {
  return (
    <View style={{ flexDirection: "row", gap: 16, flexWrap: "wrap", justifyContent: "center" }}>
      {items.map((i) => (
        <View key={i.label} style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
          <Svg width={18} height={4}>
            <SvgLine x1={0} y1={2} x2={18} y2={2} stroke={i.color} strokeWidth={2} strokeDasharray={i.dash ? "4 3" : undefined} />
          </Svg>
          <Txt size={13}>{i.label}</Txt>
        </View>
      ))}
    </View>
  );
}

/** Linea cumulata con assi, griglia, proiezione tratteggiata e media. */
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
  const H = 190, L = 48, R = 8, T = 8, B = 24;
  const max = Math.max(...actual, projected, average ?? 0, 1);
  const top = niceMax(max);
  const x = (i: number) => L + (i / Math.max(steps - 1, 1)) * (w - L - R);
  const y = (v: number) => T + (H - T - B) * (1 - v / top);
  const last = actual.length - 1;
  const ticks = [0, 1, 2, 3, 4].map((k) => (top * k) / 4);
  const [sel, setSel] = useState<number | null>(null);
  const scrub = useScrub((px) =>
    setSel(Math.min(Math.max(Math.round(((px - L) / Math.max(w - L - R, 1)) * (steps - 1)), 0), steps - 1)));
  const spent = sel !== null && sel <= last ? actual[sel]! : null;
  const proj = sel !== null && showProjection ? path?.find(([i]) => i === sel)?.[1] ?? null : null;
  const tip = sel !== null && (spent !== null || proj !== null)
    ? {
        x: x(sel), y: y(spent ?? proj!),
        text: [dayLabels?.[sel], spent !== null ? `Speso ${money(spent)}` : null, proj !== null ? `Proiezione ${money(proj)}` : null]
          .filter(Boolean).join(" · "),
      }
    : null;
  return (
    <View onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={label} style={{ gap: 12 }}>
      <GestureDetector gesture={scrub}>
      <View collapsable={false}>
      <Bubble tip={tip} w={w} />
      {w > 0 ? (
        <Svg width={w} height={H}>
          {ticks.map((v) => (
            <G key={v}>
              <SvgLine x1={L} x2={w - R} y1={y(v)} y2={y(v)} stroke={t.border} strokeWidth={1} />
              <SvgText fontFamily="sans-serif" x={L - 6} y={y(v) + 4} fontSize={12} fill={t.muted} textAnchor="end">{compact(v)}</SvgText>
            </G>
          ))}
          {average !== null ? (
            <SvgLine x1={L} x2={w - R} y1={y(average)} y2={y(average)} stroke={t.muted} strokeWidth={1.5} opacity={0.6} />
          ) : null}
          <Polyline points={actual.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke={t.brand} strokeWidth={2} />
          {showProjection && last >= 0 ? (
            <Polyline
              points={
                path?.length
                  ? path.map(([i, v]) => `${x(i)},${y(v)}`).join(" ")
                  : `${x(last)},${y(actual[last]!)} ${x(steps - 1)},${y(projected)}`
              }
              fill="none" stroke={t.brand} strokeWidth={2} strokeDasharray="5 4"
            />
          ) : null}
          {xLabels.map(([i, text]) => (
            <SvgText fontFamily="sans-serif"
              key={text} x={Math.min(Math.max(x(i), L + 12), w - R - 14)} y={H - 6} fontSize={12}
              fill={t.muted} textAnchor="middle"
            >
              {text}
            </SvgText>
          ))}
          {tip ? <SvgLine x1={x(sel!)} x2={x(sel!)} y1={T} y2={H - B} stroke={t.brand} strokeOpacity={0.4} /> : null}
        </Svg>
      ) : <View style={{ height: H }} />}
      </View>
      </GestureDetector>
      <Legend
        items={[
          { label: "Speso", color: t.brand },
          ...(showProjection ? [{ label: "Proiezione", color: t.brand, dash: true }] : []),
          ...(average !== null ? [{ label: "Spesa media", color: t.muted }] : []),
        ]}
      />
    </View>
  );
}

/** Fine asse con quattro intervalli da un passo tondo (150, 600…), come gli assi del sito. */
function niceMax(v: number) {
  const raw = v / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  return ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((c) => c >= n - 1e-9) ?? 10) * mag * 4;
}

/** Barre verticali per periodo, con griglia e importi compatti sull'asse. */
export function ColumnChart({
  points,
}: { points: { label: string; value: number; parts?: { value: number; color: string; opacity?: number }[] }[] }) {
  const t = useTheme();
  const [w, onLayout] = useWidth();
  const [sel, setSel] = useState<number | null>(null);
  const H = 256, L = 52, R = 8, T = 8, B = 26;
  const top = niceMax(Math.max(...points.map((p) => p.value), 1));
  const ticks = [0, 1, 2, 3, 4].map((k) => (top * k) / 4);
  const inner = w - L - R;
  const step = inner / Math.max(points.length, 1);
  const bar = Math.min(36, step * 0.7);
  const y = (v: number) => T + (H - T - B) * (1 - v / top);
  // Meno etichette se non c'è posto: una ogni `skip` colonne.
  const skip = Math.max(1, Math.ceil(points.length / Math.max(Math.floor(inner / 52), 1)));
  const scrub = useScrub((px) => setSel(Math.min(Math.max(Math.floor((px - L) / step), 0), points.length - 1)));
  const p = sel !== null ? points[sel] : undefined;
  const tip = p && sel !== null
    ? { x: L + step * sel + step / 2, y: y(p.value), text: `${p.label} · ${money(p.value)}` }
    : null;
  return (
    <View onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel="Spesa per periodo">
      <GestureDetector gesture={scrub}>
      <View collapsable={false}>
      <Bubble tip={tip} w={w} />
      {w > 0 ? (
        <Svg width={w} height={H}>
          {ticks.map((v) => (
            <G key={v}>
              <SvgLine x1={L} x2={w - R} y1={y(v)} y2={y(v)} stroke={t.border} strokeWidth={1} />
              <SvgText fontFamily="sans-serif" x={L - 8} y={y(v) + 4} fontSize={12} fill={t.muted} textAnchor="end">{compact(v)}</SvgText>
            </G>
          ))}
          {points.map((p, i) => {
            const cx = L + step * i + step / 2;
            return (
              <G key={p.label}>
                {p.parts ? (
                  (() => {
                    let acc = 0;
                    return p.parts.map((part, k) => {
                      const y0 = y(acc), y1 = y(acc + part.value);
                      acc += part.value;
                      return (
                        <Rect
                          key={k} x={cx - bar / 2} y={y1} width={bar} height={Math.max(y0 - y1 - 1, 0)}
                          fill={part.color} opacity={part.opacity ?? 1}
                        />
                      );
                    });
                  })()
                ) : (
                  <Rect
                    x={cx - bar / 2} y={y(p.value)} width={bar} height={Math.max(y(0) - y(p.value), 0)}
                    rx={4} fill={t.primary}
                  />
                )}
                {i % skip === 0 ? (
                  <SvgText fontFamily="sans-serif" x={cx} y={H - 6} fontSize={12} fill={t.muted} textAnchor="middle">{p.label}</SvgText>
                ) : null}
                <Rect
                  x={cx - step / 2} y={T} width={step} height={H - T - B} fill="transparent"
                  onPress={() => setSel(sel === i ? null : i)}
                />
              </G>
            );
          })}
        </Svg>
      ) : <View style={{ height: H }} />}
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
    const a = ratio * 2 * Math.PI - Math.PI / 2;
    return `${50 + rad * Math.cos(a)} ${50 + rad * Math.sin(a)}`;
  };
  const pos = slices.filter((s) => s.value > 0);
  // Dito sull'anello: lo spicchio sotto il dito, trovato dall'angolo.
  const scrub = useScrub((px, py) => {
    const dx = px - SIZE / 2, dyy = py - SIZE / 2, dist = Math.hypot(dx, dyy);
    if (dist < (SIZE / 2) * (r / R) || dist > SIZE / 2 || total <= 0) return;
    const ratio = (((Math.atan2(dyy, dx) + Math.PI / 2) / (2 * Math.PI)) + 1) % 1;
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
        const a = ((from + to) / 2) * 2 * Math.PI - Math.PI / 2, rr = ((R + r) / 2 / 100) * SIZE;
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
            : `M ${pt(from, R)} A ${R} ${R} 0 ${big} 1 ${pt(to, R)} L ${pt(to, r)} A ${r} ${r} 0 ${big} 0 ${pt(from, r)} Z`;
          return <Path key={s.key} d={d} fill={s.color} stroke={t.card} strokeWidth={1.2} onPress={() => setSel(sel?.key === s.key ? null : { key: s.key })} />;
        })}
      </Svg>
      </View>
      </GestureDetector>
      <View style={{ alignSelf: "stretch" }}>
        {slices.map((s) => (
          <Pressable
            key={s.key} disabled={!onPress} onPress={() => onPress?.(s.key)} accessibilityRole={onPress ? "button" : undefined}
            style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 36, paddingHorizontal: 4 }}
          >
            <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: s.color }} />
            <Txt style={{ flex: 1 }} numberOfLines={1}>{s.label}</Txt>
            <Txt>{money(s.value)}</Txt>
            <Txt size={12} tone="muted" style={{ width: 48, textAlign: "right" }}>
              {total > 0 ? `${Math.round((s.value / total) * 100)}%` : ""}
            </Txt>
          </Pressable>
        ))}
      </View>
      {hint ? <Txt size={12} tone="muted" style={{ alignSelf: "flex-start" }}>{hint}</Txt> : null}
    </View>
  );
}

/** Classifica con barra sottile: nome e importo, barra, "N scontrini · quota". */
export function RankBars({
  rows, onPress, limit = 10, color,
}: {
  rows: { key: string; label: string; value: number; detail: string; color?: string }[];
  onPress?: (key: string) => void; limit?: number; color?: string;
}) {
  const t = useTheme();
  const [all, setAll] = useState(false);
  const max = Math.max(...rows.map((r) => Math.abs(r.value)), 0.01);
  return (
    <View style={{ gap: 14 }}>
      {(all ? rows : rows.slice(0, limit)).map((r) => (
        <Pressable
          key={r.key} disabled={!onPress} onPress={() => onPress?.(r.key)}
          accessibilityRole={onPress ? "button" : undefined} style={{ gap: 6 }}
        >
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Txt style={{ flex: 1 }} numberOfLines={1}>{r.label}</Txt>
            <Txt>{money(r.value)}</Txt>
          </View>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: t.soft }}>
            <View
              style={{
                height: 8, borderRadius: 4, width: `${(Math.abs(r.value) / max) * 100}%`,
                backgroundColor: r.color ?? color ?? t.primary,
              }}
            />
          </View>
          <Txt size={13} tone="muted">{r.detail}</Txt>
        </Pressable>
      ))}
      {rows.length > limit ? (
        <Pressable onPress={() => setAll(!all)} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 12 }}>
          <Txt>{all ? "Mostra meno" : `Mostra tutti (${rows.length})`}</Txt>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Flusso dai negozi (sinistra) alle categorie (destra): bande larghe quanto l'importo. */
export function Sankey({
  links, storeColor, categoryColorOf, otherLabel,
}: {
  links: { store: string; category: string; total: number }[];
  storeColor: (store: string) => string;
  categoryColorOf: (category: string) => string;
  otherLabel: string;
}) {
  const t = useTheme();
  const [w, onLayout] = useWidth();
  const byStore = new Map<string, number>();
  for (const l of links) byStore.set(l.store, (byStore.get(l.store) ?? 0) + l.total);
  const top = [...byStore].sort((a, b) => b[1] - a[1]).slice(0, 7).map(([s]) => s);
  const left = (s: string) => (top.includes(s) ? s : otherLabel);
  const merged = new Map<string, number>();
  for (const l of links) {
    const k = `${left(l.store)}\u0000${l.category}`;
    merged.set(k, (merged.get(k) ?? 0) + l.total);
  }
  const edges = [...merged].map(([k, total]) => {
    const [s, c] = k.split("\u0000") as [string, string];
    return { s, c, total };
  });
  const sum = (key: "s" | "c") => {
    const m = new Map<string, number>();
    for (const e of edges) m.set(e[key], (m.get(e[key]) ?? 0) + e.total);
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  const stores = sum("s"), cats = sum("c");
  const total = edges.reduce((s, e) => s + e.total, 0);
  if (!total) return <Txt tone="muted">Servono almeno un negozio e una categoria con spese.</Txt>;
  const H = 340, gap = 6, LW = 128, RW = 8, nodeW = 10;
  const scale = (H - gap * (Math.max(stores.length, cats.length) - 1)) / total;
  const layout = (list: [string, number][]) => {
    let yy = 0;
    return new Map(list.map(([k, v]) => {
      const node = { y: yy, h: Math.max(v * scale, 2) };
      yy += node.h + gap;
      return [k, node] as const;
    }));
  };
  const L = layout(stores), Rn = layout(cats);
  const x0 = LW + nodeW, x1 = w - RW - nodeW - 56;
  const cursorL = new Map<string, number>(), cursorR = new Map<string, number>();
  const sorted = [...edges].sort((a, b) => b.total - a.total);
  return (
    <View onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel="Flusso della spesa dai negozi alle categorie">
      {w > 0 ? (
        <Svg width={w} height={H + 4}>
          {sorted.map((e) => {
            const a = L.get(e.s)!, b = Rn.get(e.c)!, hh = e.total * scale;
            const ya = a.y + (cursorL.get(e.s) ?? 0), yb = b.y + (cursorR.get(e.c) ?? 0);
            cursorL.set(e.s, (cursorL.get(e.s) ?? 0) + hh);
            cursorR.set(e.c, (cursorR.get(e.c) ?? 0) + hh);
            const mx = (x0 + x1) / 2;
            return (
              <Path
                key={`${e.s}-${e.c}`} fill={categoryColorOf(e.c)} opacity={0.4}
                d={`M ${x0} ${ya} C ${mx} ${ya} ${mx} ${yb} ${x1} ${yb} L ${x1} ${yb + hh} C ${mx} ${yb + hh} ${mx} ${ya + hh} ${x0} ${ya + hh} Z`}
              />
            );
          })}
          {stores.map(([s, v]) => {
            const n = L.get(s)!;
            return (
              <G key={s}>
                <Rect x={LW} y={n.y} width={nodeW} height={n.h} rx={2} fill={s === otherLabel ? t.muted : storeColor(s)} />
                <SvgText fontFamily="sans-serif" x={LW - 6} y={n.y + n.h / 2 + 4} fontSize={12} fill={t.text} textAnchor="end">
                  {`${s.length > 14 ? `${s.slice(0, 13)}…` : s} ${Math.round(v)} €`}
                </SvgText>
              </G>
            );
          })}
          {cats.map(([c, v]) => {
            const n = Rn.get(c)!;
            return (
              <G key={c}>
                <Rect x={x1} y={n.y} width={nodeW} height={n.h} rx={2} fill={categoryColorOf(c)} />
                <SvgText fontFamily="sans-serif" x={x1 + nodeW + 6} y={n.y + n.h / 2 + 4} fontSize={12} fill={t.text}>
                  {`${c.charAt(0).toUpperCase()}${c.slice(1, 5)}. ${Math.round(v)}`}
                </SvgText>
              </G>
            );
          })}
        </Svg>
      ) : <View style={{ height: H }} />}
    </View>
  );
}

/** Calendario a caselle: l'intensità del colore segue la spesa del giorno. */
export function Heatmap({
  days, totals, weekday0,
}: { days: string[]; totals: Map<string, number>; weekday0: number }) {
  const t = useTheme();
  const max = Math.max(...totals.values(), 0.01);
  const level = (v: number) => (v <= 0 ? 0 : Math.min(4, Math.ceil((v / max) * 4)));
  const alpha = ["", "4d", "80", "bf", "ff"];
  const fill = (l: number) => (l === 0 ? t.soft : `${t.brand}${alpha[l]}`);
  const cells: (string | null)[] = [...new Array<null>(weekday0).fill(null), ...days];
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row" }}>
        {["L", "M", "M", "G", "V", "S", "D"].map((d, i) => (
          <View key={i} style={{ width: `${100 / 7}%`, alignItems: "center" }}>
            <Txt size={14} tone="muted">{d}</Txt>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {cells.map((d, i) => {
          const v = d ? (totals.get(d) ?? 0) : 0;
          const l = level(v);
          return (
            <View key={d ?? `e${i}`} style={{ width: `${100 / 7}%`, aspectRatio: 1, padding: 3 }}>
              {d ? (
                <View
                  accessible accessibilityLabel={`${d}: ${v > 0 ? money(v) : "nessuna spesa"}`}
                  style={{ flex: 1, borderRadius: 10, backgroundColor: fill(l), padding: 5 }}
                >
                  <Txt size={12} style={{ color: l >= 3 ? "#1e293b" : t.muted }}>{Number(d.slice(8))}</Txt>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "flex-end" }}>
        <Txt size={13} tone="muted">Meno</Txt>
        {[0, 1, 2, 3, 4].map((l) => (
          <View key={l} style={{ width: 16, height: 16, borderRadius: 4, backgroundColor: fill(l) }} />
        ))}
        <Txt size={13} tone="muted">Di più</Txt>
      </View>
    </View>
  );
}


/** Menu a tendina come i select del sito: campo con freccia, elenco in un pannello. */
export function SelectField({
  label, value, options, allLabel, onChange, noAll,
}: {
  label: string; value: string | null; options: { value: string; label: string }[];
  allLabel: string; onChange: (value: string | null) => void; noAll?: boolean;
}) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const shown = options.find((o) => o.value === value)?.label ?? allLabel;
  const rows = noAll ? options : [{ value: "", label: allLabel }, ...options];
  return (
    <View style={{ gap: 6 }}>
      <Txt size={14} bold>{label}</Txt>
      <Pressable
        accessibilityRole="combobox" accessibilityLabel={label} onPress={() => setOpen(true)}
        style={{
          minHeight: 48, borderRadius: RADIUS.control, borderWidth: 1, borderColor: t.input,
          backgroundColor: t.card, paddingHorizontal: 14, flexDirection: "row", alignItems: "center",
        }}
      >
        <Txt style={{ flex: 1 }} numberOfLines={1}>{shown}</Txt>
        <Txt tone="muted">⌄</Txt>
      </Pressable>
      <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable
          onPress={() => setOpen(false)}
          style={{ flex: 1, backgroundColor: "#0f172a88", justifyContent: "center", padding: 24 }}
        >
          <View style={{ backgroundColor: t.card, borderRadius: RADIUS.card, maxHeight: "70%", overflow: "hidden" }}>
            <ScrollView>
              {rows.map((o) => (
                <Pressable
                  key={o.value} accessibilityRole="menuitem"
                  onPress={() => { onChange(o.value || null); setOpen(false); }}
                  style={{ minHeight: 48, justifyContent: "center", paddingHorizontal: 16, backgroundColor: (o.value || null) === value ? t.soft : undefined }}
                >
                  <Txt bold={(o.value || null) === value}>{o.label}</Txt>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

/** Cursore a due maniglie sui mesi dell'ultimo anno, con un punto per mese. */
export function RangeSlider({
  count, start, end, onChange, labels,
}: {
  count: number; start: number; end: number; onChange: (start: number, end: number) => void;
  labels: [string, string, string];
}) {
  const t = useTheme();
  const [w, onLayout] = useWidth();
  const pad = 14;
  const step = w > 0 ? (w - pad * 2) / (count - 1) : 1;
  const live = useRef({ start, end, step, onChange });
  live.current = { start, end, step, onChange };
  const drag = (which: "start" | "end") => {
    let from = 0;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => { from = live.current[which]; },
      onPanResponderMove: (_, g) => {
        const { start: s, end: e, step: st, onChange: cb } = live.current;
        const i = Math.min(count - 1, Math.max(0, Math.round(from + g.dx / st)));
        if (which === "start") cb(Math.min(i, e), e);
        else cb(s, Math.max(i, s));
      },
    });
  };
  const pans = useRef({ start: drag("start"), end: drag("end") }).current;
  const x = (i: number) => pad + i * step;
  const thumb = (i: number, which: "start" | "end") => (
    <View
      {...pans[which].panHandlers}
      accessibilityRole="adjustable" accessibilityLabel={which === "start" ? "Mese iniziale" : "Mese finale"}
      style={{
        position: "absolute", left: x(i) - 14, top: 6, width: 28, height: 28, borderRadius: 14,
        backgroundColor: "#fff", borderWidth: 1, borderColor: t.input, elevation: 2,
        shadowColor: "#0f172a", shadowOpacity: 0.2, shadowRadius: 2, shadowOffset: { width: 0, height: 1 },
      }}
    />
  );
  return (
    <View onLayout={onLayout} style={{ gap: 6 }}>
      <View style={{ height: 40, justifyContent: "center" }}>
        {w > 0 ? (
          <>
            <View style={{ position: "absolute", left: pad, right: pad, top: 18, height: 4, borderRadius: 2, backgroundColor: t.soft }} />
            <View style={{ position: "absolute", left: x(start), width: x(end) - x(start), top: 18, height: 4, borderRadius: 2, backgroundColor: t.brand }} />
            {Array.from({ length: count }, (_, i) => (
              <View key={i} style={{ position: "absolute", left: x(i) - 2, top: 18, width: 4, height: 4, borderRadius: 2, backgroundColor: t.input }} />
            ))}
            {thumb(start, "start")}
            {end !== start ? thumb(end, "end") : null}
            {end === start ? thumb(end, "end") : null}
          </>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 4 }}>
        {labels.map((l, i) => <Txt key={i} size={13} tone="muted">{l}</Txt>)}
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
        borderRadius: 10, paddingHorizontal: 12, minHeight: 40, backgroundColor: t.card,
      }}
    >
      <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: color, opacity }} />
      <Txt size={14}>{label}</Txt>
      <Txt size={14} tone="muted">{value}</Txt>
    </View>
  );
}

/** Media per giorno della settimana: colonne con l'importo sopra, la più alta in ambra. */
export function WeekdayColumns({ values }: { values: number[] }) {
  const t = useTheme();
  const [w, onLayout] = useWidth();
  const H = 150, T = 22, B = 22;
  const max = Math.max(...values, 0.01);
  const step = w / 7;
  const peak = values.indexOf(Math.max(...values));
  const label = (v: number) => (v <= 0 ? "–" : v < 10 ? `${v.toFixed(1).replace(".", ",")} €` : `${Math.round(v)} €`);
  return (
    <View onLayout={onLayout}>
      {w > 0 ? (
        <Svg width={w} height={H}>
          {values.map((v, i) => {
            const bh = v <= 0 ? 4 : Math.max(((H - T - B) * v) / max, 4);
            const top = H - B - bh;
            return (
              <G key={i}>
                <Rect x={i * step + 3} y={top} width={step - 6} height={bh} rx={6} fill={i === peak && v > 0 ? t.brand : "#64748b"} />
                <SvgText fontFamily="sans-serif" x={i * step + step / 2} y={top - 6} fontSize={12} fill={t.muted} textAnchor="middle">{label(v)}</SvgText>
                <SvgText fontFamily="sans-serif" x={i * step + step / 2} y={H - 6} fontSize={13} fill={t.muted} textAnchor="middle">{"LMMGVSD"[i]}</SvgText>
              </G>
            );
          })}
        </Svg>
      ) : <View style={{ height: H }} />}
    </View>
  );
}

/** Acquisti (x) contro prezzo medio (y); l'area della bolla è la spesa totale. */
export function Scatter({ points }: { points: { x: number; y: number; size: number; label: string }[] }) {
  const t = useTheme();
  const [sel, setSel] = useState<number | null>(null);
  const [w, onLayout] = useWidth();
  const H = 290, L = 44, R = 16, T = 20, B = 36;
  const xMax = Math.max(...points.map((p) => p.x)) + 1;
  const yTop = niceMax(Math.max(...points.map((p) => p.y), 1) * 1.1);
  const sMax = Math.max(...points.map((p) => p.size), 0.01);
  const x = (v: number) => L + (v / xMax) * (w - L - R);
  const y = (v: number) => T + (H - T - B) * (1 - v / yTop);
  const near = (px: number, py: number) => {
    let best = -1, bd = 36;
    points.forEach((p, i) => {
      const dd = Math.hypot(x(p.x) - px, y(p.y) - py);
      if (dd < bd) { bd = dd; best = i; }
    });
    return best;
  };
  const scrub = useScrub((px, py) => { const i = near(px, py); if (i >= 0) setSel(i); });
  const yTicks = [0, 1, 2, 3, 4].map((k) => (yTop * k) / 4);
  const xTicks = Array.from({ length: xMax + 1 }, (_, i) => i);
  const sp = sel !== null ? points[sel] : undefined;
  return (
    <View onLayout={onLayout}>
      <GestureDetector gesture={scrub}>
      <View collapsable={false}>
      <Bubble
        tip={sp ? { x: x(sp.x), y: y(sp.y) - (5 + 11 * Math.sqrt(sp.size / sMax)), text: `${sp.label} · ${sp.x} acquisti · media ${money(sp.y)} · spesa ${money(sp.size)}` } : null}
        w={w}
      />
      {w > 0 ? (
        <Svg width={w} height={H}>
          <Rect x={L} y={T} width={w - L - R} height={H - T - B} fill="none" stroke={t.border} />
          {yTicks.map((v) => (
            <G key={v}>
              <SvgLine x1={L} x2={w - R} y1={y(v)} y2={y(v)} stroke={t.border} />
              <SvgText fontFamily="sans-serif" x={L - 6} y={y(v) + 4} fontSize={12} fill={t.muted} textAnchor="end">{`${Math.round(v)} €`}</SvgText>
            </G>
          ))}
          {xTicks.map((v) => (
            <G key={v}>
              <SvgLine x1={x(v)} x2={x(v)} y1={T} y2={H - B} stroke={t.border} />
              <SvgText fontFamily="sans-serif" x={x(v)} y={H - B + 16} fontSize={12} fill={t.muted} textAnchor="middle">{v}</SvgText>
            </G>
          ))}
          <SvgText fontFamily="sans-serif" x={(L + w - R) / 2} y={H - 4} fontSize={13} fill={t.muted} textAnchor="middle">Acquisti</SvgText>
          {points.map((p, i) => (
            <Circle
              key={i} cx={x(p.x)} cy={y(p.y)} r={5 + 11 * Math.sqrt(p.size / sMax)} fill={t.brand}
              opacity={sel === null || sel === i ? 0.8 : 0.35} onPress={() => setSel(sel === i ? null : i)}
            />
          ))}
        </Svg>
      ) : <View style={{ height: H }} />}
      </View>
      </GestureDetector>
    </View>
  );
}

/** Linee su asse temporale (un punto per giorno), una serie per negozio: Andamento del prezzo. */
export function MultiLine({
  series, label,
}: {
  series: { name: string; color: string; points: { day: string; value: number }[] }[];
  label: string;
}) {
  const t = useTheme();
  const [w, onLayout] = useWidth();
  const [sel, setSel] = useState<{ name: string; day: string } | null>(null);
  const H = 256, L = 56, R = 16, T = 12, B = 26;
  const all = series.flatMap((s) => s.points);
  const time = (d: string) => Date.parse(`${d}T12:00:00Z`);
  const t0 = Math.min(...all.map((p) => time(p.day))), t1 = Math.max(...all.map((p) => time(p.day)));
  let lo = Math.min(...all.map((p) => p.value)), hi = Math.max(...all.map((p) => p.value));
  if (hi - lo < 0.01) { lo -= 0.5; hi += 0.5; }
  const pad = (hi - lo) * 0.1;
  lo = Math.max(0, lo - pad); hi += pad;
  const ticks = [0, 1, 2, 3, 4].map((k) => lo + ((hi - lo) * k) / 4);
  const x = (d: string) => L + (t1 === t0 ? (w - L - R) / 2 : ((time(d) - t0) / (t1 - t0)) * (w - L - R));
  const y = (v: number) => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("it-IT", { day: "numeric", month: "short", timeZone: "UTC" });
  const nearest = (px: number, py: number) => {
    let best: { name: string; day: string } | null = null, bd = Infinity;
    series.forEach((se) => se.points.forEach((p) => {
      const dd = Math.hypot(x(p.day) - px, y(p.value) - py);
      if (dd < bd) { bd = dd; best = { name: se.name, day: p.day }; }
    }));
    return best;
  };
  const scrub = useScrub((px, py) => { const b = nearest(px, py); if (b) setSel(b); });
  const first = new Date(t0).toISOString().slice(0, 10), last = new Date(t1).toISOString().slice(0, 10);
  return (
    <View onLayout={onLayout} accessible accessibilityRole="image" accessibilityLabel={label}>
      <GestureDetector gesture={scrub}>
      <View collapsable={false}>
      <Bubble
        tip={(() => {
          const pt = sel && series.find((s) => s.name === sel.name)?.points.find((p) => p.day === sel.day);
          return sel && pt ? { x: x(sel.day), y: y(pt.value), text: `${sel.name} · ${short(sel.day)} · ${money(pt.value)}` } : null;
        })()}
        w={w}
      />
      {w > 0 ? (
        <Svg width={w} height={H}>
          {ticks.map((v) => (
            <G key={v}>
              <SvgLine x1={L} x2={w - R} y1={y(v)} y2={y(v)} stroke={t.border} strokeWidth={1} />
              <SvgText fontFamily="sans-serif" x={L - 8} y={y(v) + 4} fontSize={12} fill={t.muted} textAnchor="end">{money(v)}</SvgText>
            </G>
          ))}
          <SvgText fontFamily="sans-serif" x={L} y={H - 6} fontSize={12} fill={t.muted} textAnchor="start">{short(first)}</SvgText>
          {last !== first ? (
            <SvgText fontFamily="sans-serif" x={w - R} y={H - 6} fontSize={12} fill={t.muted} textAnchor="end">{short(last)}</SvgText>
          ) : null}
          {series.map((s) => (
            <G key={s.name}>
              <Polyline
                points={s.points.map((p) => `${x(p.day)},${y(p.value)}`).join(" ")}
                fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round"
              />
              {s.points.map((p) => (
                <Circle
                  key={p.day} cx={x(p.day)} cy={y(p.value)} r={sel?.name === s.name && sel.day === p.day ? 6 : 4}
                  fill={s.color} stroke={t.card} strokeWidth={2}
                  onPress={() => setSel(sel?.name === s.name && sel.day === p.day ? null : { name: s.name, day: p.day })}
                />
              ))}
            </G>
          ))}
        </Svg>
      ) : <View style={{ height: H }} />}
      </View>
      </GestureDetector>
    </View>
  );
}
