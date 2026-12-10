import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { PanResponder, Pressable, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import Svg, { Circle, Line, Path, Polyline, Text as SvgText } from "react-native-svg";
import { money, percent } from "@/lib/format";
import { formatCurrency } from "@/lib/shared/format";
import { Button, Txt } from "./components";
import { CSS_EASING, DURATION } from "./motion";
import { useTheme } from "./theme";
import { alpha, tokens } from "./tokens";

export interface Point {
  key: string;
  label: string;
  value: number;
  detail?: string;
}

/** Barre orizzontali con etichetta e valore: si leggono anche senza colori. */
export function Bars({
  points, onPress, limit = 6, format = money, share,
}: {
  points: Point[];
  onPress?: (key: string) => void;
  limit?: number;
  format?: (value: number) => string;
  share?: boolean;
}) {
  const t = useTheme();
  const [all, setAll] = useState(false);
  if (points.length === 0) return <Txt tone="muted">Nessun dato nel periodo.</Txt>;
  const max = Math.max(...points.map((p) => Math.abs(p.value)), 0.01);
  const total = points.reduce((s, p) => s + p.value, 0);
  return (
    <View style={{ gap: 10 }}>
      {(all ? points : points.slice(0, limit)).map((p, i) => (
        <Pressable
          key={p.key}
          accessible
          accessibilityRole={onPress ? "button" : undefined}
          disabled={!onPress}
          onPress={() => onPress?.(p.key)}
          style={{ gap: 4, minHeight: onPress ? 48 : 0, justifyContent: "center" }}
        >
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Txt style={{ flex: 1 }}>{p.label}</Txt>
            <Txt bold>
              {format(p.value)}
              {share && total > 0 ? ` · ${percent(p.value / total)}` : ""}
            </Txt>
          </View>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: t.soft }}>
            <View
              style={{
                height: 8, borderRadius: 4, width: `${(Math.abs(p.value) / max) * 100}%`,
                backgroundColor: p.value < 0 ? t.danger : t.series[i % t.series.length],
              }}
            />
          </View>
          {p.detail ? <Txt size={13} tone="muted">{p.detail}</Txt> : null}
        </Pressable>
      ))}
      {points.length > limit ? (
        <Button
          kind="secondary"
          title={all ? "Mostra meno" : `Mostra tutti (${points.length})`}
          onPress={() => setAll(!all)}
        />
      ) : null}
    </View>
  );
}

/** Linea nel tempo. `projected` aggiunge un tratto fino al valore previsto all'ultimo passo. */
export function LineChart({
  values, label, projected, labels,
}: { values: number[]; label: string; projected?: { steps: number; value: number }; labels?: string[] }) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  // Tocco o trascinamento: seleziona il punto più vicino e ne mostra etichetta e valore, come il tooltip del sito.
  const pan = useMemo(() => {
    const pick = (x: number) => {
      if (!labels || width <= 0 || values.length === 0) return;
      const step = Math.max(projected?.steps ?? values.length, 2) - 1;
      setSel(Math.min(values.length - 1, Math.max(0, Math.round((x / width) * step))));
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => !!labels,
      onMoveShouldSetPanResponder: () => !!labels,
      onPanResponderGrant: (e) => pick(e.nativeEvent.locationX),
      onPanResponderMove: (e) => pick(e.nativeEvent.locationX),
    });
  }, [labels, width, values.length, projected?.steps]);
  const steps = Math.max(projected?.steps ?? values.length, 2);
  const max = Math.max(...values, projected?.value ?? 0, 0.01);
  const min = Math.min(...values, 0);
  const x = (i: number) => 4 + (i / (steps - 1)) * 292;
  const y = (v: number) => 96 - ((v - min) / (max - min)) * 92;
  const last = values.length - 1;
  return (
    <View
      accessible accessibilityRole="image" accessibilityLabel={label}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)} {...pan.panHandlers}
    >
      {sel !== null && labels?.[sel] !== undefined && values[sel] !== undefined ? (
        <Txt size={13} bold>{`${labels[sel]} · ${money(values[sel])}`}</Txt>
      ) : null}
      <Svg width="100%" height={120} viewBox="0 0 300 100" preserveAspectRatio="none">
        <Polyline
          points={values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
          fill="none" stroke={t.brand} strokeWidth={2.5}
        />
        {projected && last >= 0 ? (
          <Polyline
            points={`${x(last)},${y(values[last]!)} ${x(steps - 1)},${y(projected.value)}`}
            fill="none" stroke={t.warn} strokeWidth={2} strokeDasharray="5 4"
          />
        ) : null}
        {sel !== null && values[sel] !== undefined ? (
          <Circle cx={x(sel)} cy={y(values[sel])} r={4} fill={t.brand} />
        ) : null}
        {values.length === 1 ? <Circle cx={x(0)} cy={y(values[0]!)} r={3} fill={t.brand} /> : null}
      </Svg>
    </View>
  );
}

export function Pie({ points }: { points: Point[] }) {
  const t = useTheme();
  const positive = points.filter((p) => p.value > 0).sort((a, b) => b.value - a.value);
  const rest = positive.slice(5).reduce((s, p) => s + p.value, 0);
  const slices = [
    ...positive.slice(0, 5),
    ...(rest > 0 ? [{ key: "_altri", label: "Altri", value: rest }] : []),
  ];
  const total = slices.reduce((s, p) => s + p.value, 0);
  if (total === 0) return <Txt tone="muted">Nessun dato.</Txt>;
  const at = (ratio: number) => {
    const angle = ratio * 2 * Math.PI - Math.PI / 2;
    return `${50 + 40 * Math.cos(angle)} ${50 + 40 * Math.sin(angle)}`;
  };
  let start = 0;
  return (
    <View style={{ gap: 10 }}>
      <Svg width={150} height={150} viewBox="0 0 100 100" style={{ alignSelf: "center" }}>
        {slices.map((p, i) => {
          const from = start;
          start += p.value / total;
          const color = t.series[i % t.series.length];
          return slices.length === 1 ? (
            <Circle key={p.key} cx={50} cy={50} r={40} fill="none" stroke={color} strokeWidth={16} />
          ) : (
            <Path
              key={p.key}
              d={`M ${at(from)} A 40 40 0 ${start - from > 0.5 ? 1 : 0} 1 ${at(start)}`}
              fill="none" stroke={color} strokeWidth={16}
            />
          );
        })}
      </Svg>
      {slices.map((p, i) => (
        <View key={p.key} accessible style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <View
            style={{
              width: 12, height: 12, borderRadius: 3, backgroundColor: t.series[i % t.series.length],
            }}
          />
          <Txt style={{ flex: 1 }}>{p.label}</Txt>
          <Txt bold>{`${money(p.value)} · ${percent(p.value / total)}`}</Txt>
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------- assi e griglia (recharts)

/**
 * Assi comuni dei grafici della web (recharts 3): tick `axisTick` (muted, 12), niente trattini,
 * YAxis largo 56 con etichette a destra a 56 - 8 (tickSize 6 + tickMargin 2) centrate con
 * dy 0,355em; XAxis alto 30 con etichette a 8 sotto l'asse e dy 0,71em; CartesianGrid solo
 * orizzontale stroke border. Le tacche Y vengono da `niceTicks` (dominio [0, "auto"]).
 */
export const AXIS = { fontSize: 12, yWidth: 56, xHeight: 30, tickOffset: 8 } as const;
export { niceTicks } from "./ticks";

/** Linee orizzontali di CartesianGrid (`vertical={false}`) alle quote `ys`, da `x1` a `x2`. Da usare dentro un Svg. */
export function GridLines({ ys, x1, x2, dash }: { ys: number[]; x1: number; x2: number; dash?: string }) {
  const t = useTheme();
  return <>{ys.map((y) => <Line key={y} x1={x1} x2={x2} y1={y} y2={y} stroke={t.border} strokeWidth={1} strokeDasharray={dash} />)}</>;
}

/** Etichette di YAxis: `ticks` con quota `y(v)`, allineate a destra a `AXIS.yWidth - 8` (+ `left`). */
export function YAxisLabels({
  ticks, y, format, left = 0, width = AXIS.yWidth,
}: { ticks: number[]; y: (v: number) => number; format: (v: number) => string; left?: number; width?: number }) {
  const t = useTheme();
  return (
    <>
      {ticks.map((v) => (
        <SvgText
          key={v} x={left + width - AXIS.tickOffset} y={y(v) + AXIS.fontSize * 0.355} fontSize={AXIS.fontSize}
          fontFamily="sans-serif" fill={t.mutedForeground} textAnchor="end"
        >
          {format(v)}
        </SvgText>
      ))}
    </>
  );
}

/** Etichette di XAxis (centrate su `x`) sotto l'asse a quota `top`; `axisLine`: linea dell'asse stroke border. */
export function XAxisLabels({
  items, top, axisLine, x1 = 0, x2 = 0,
}: { items: { x: number; label: string }[]; top: number; axisLine?: boolean; x1?: number; x2?: number }) {
  const t = useTheme();
  return (
    <>
      {axisLine ? <Line x1={x1} x2={x2} y1={top} y2={top} stroke={t.border} strokeWidth={1} /> : null}
      {items.map((i) => (
        <SvgText
          key={`${i.x}-${i.label}`} x={i.x} y={top + AXIS.tickOffset + AXIS.fontSize * 0.71} fontSize={AXIS.fontSize}
          fontFamily="sans-serif" fill={t.mutedForeground} textAnchor="middle"
        >
          {i.label}
        </SvgText>
      ))}
    </>
  );
}

// ---------------------------------------------------------------- tooltip

/**
 * Tooltip di recharts con `tooltipStyle` della web: bg popover, bordo 1 border, raggio 8,
 * testo 12 (line-height 18), padding 10, senza a capo; etichetta e righe "nome : valore"
 * (py 4) nel colore della serie. Posizione come TooltipBoundingBox: 10 a destra e sotto il
 * punto, ribaltato a sinistra/sopra se esce da `area` (l'area del grafico, senza assi), mai
 * prima del suo inizio; mentre è attivo si sposta con `transform 400ms ease`.
 * Resta montato da nascosto (`point` null) per ripartire dall'ultima posizione, come recharts.
 */
export function ChartTooltip({
  point, area, label, items,
}: {
  point: { x: number; y: number } | null;
  area: { x: number; y: number; width: number; height: number };
  label: string;
  items: { name: string; value: string; color: string }[];
}) {
  const t = useTheme();
  const [box, setBox] = useState({ w: -1, h: -1 });
  const last = useRef({ x: 0, y: 0 });
  const wasShown = useRef(false);
  const axis = (c: number, size: number, start: number, length: number) => {
    const positive = c + 10;
    if (positive + size > start + length) return Math.max(c - size - 10, start);
    return Math.max(positive, start);
  };
  const shown = Boolean(point) && box.w >= 0;
  const pos = point && shown ? { x: axis(point.x, box.w, area.x, area.width), y: axis(point.y, box.h, area.y, area.height) } : last.current;
  // La transizione vale solo tra due posizioni attive: alla comparsa il tooltip salta al punto.
  const animate = shown && wasShown.current;
  useEffect(() => {
    last.current = pos;
    wasShown.current = shown;
  });
  return (
    <Animated.View
      pointerEvents="none"
      onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={{
        position: "absolute", top: 0, left: 0, opacity: shown ? 1 : 0,
        transform: [{ translateX: pos.x }, { translateY: pos.y }],
        transitionProperty: "transform", transitionDuration: animate ? DURATION.tooltip : 0,
        transitionTimingFunction: CSS_EASING.css,
        padding: 10, backgroundColor: t.popover, borderWidth: 1, borderColor: t.border, borderRadius: tokens.radius.md,
      }}
    >
      <Txt size={12} numberOfLines={1} style={{ color: t.popoverForeground, lineHeight: 18 }}>{label}</Txt>
      {items.map((i) => (
        <Txt key={i.name} size={12} numberOfLines={1} style={{ color: i.color, lineHeight: 18, paddingVertical: 4 }}>
          {`${i.name} : ${i.value}`}
        </Txt>
      ))}
    </Animated.View>
  );
}

// ---------------------------------------------------------------- BarList

export type BarListRow = {
  key: string;
  label: string;
  /** Valore che decide la lunghezza della barra. */
  value: number;
  /** Testo del valore; di default l'importo in euro. */
  valueLabel?: string;
  /** Riga sotto la barra. */
  detail?: ReactNode;
  /** Colore della barra; di default chart-1. */
  color?: string;
  /** Colore del valore (verde risparmio, rosso rincaro). */
  valueColor?: string;
  /** Riga premibile (link della web, es. allo scontrino). */
  onPress?: () => void;
  /** Controllo accanto alla riga, fuori dalla parte premibile (gap 12). */
  action?: ReactNode;
};

/**
 * BarList della web: lista gap-3; riga = label text-sm medium troncata e valore tabellare
 * (baseline, gap 12), barra h-2 bg-muted rounded-full (min 1%, chart-1), dettaglio xs muted.
 * Le righe premibili sono -mx-2 px-2 py-1 rounded-lg con bg-muted/60 alla pressione. Oltre
 * `limit` (10) c'è "Mostra tutti (N)" / "Mostra meno", ghost sm h-11 a sinistra.
 */
export function BarList({
  rows, limit = 10, onSelect,
}: { rows: BarListRow[]; limit?: number; onSelect?: (key: string) => void }) {
  const t = useTheme();
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? rows : rows.slice(0, limit);
  const max = Math.max(...rows.map((r) => Math.abs(r.value)), 0);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ gap: 12 }}>
        {shown.map((row) => {
          const content = (
            <>
              <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
                <Txt size="sm" weight="medium" numberOfLines={1} style={{ flexShrink: 1 }}>{row.label}</Txt>
                <Txt size="sm" style={{ flexShrink: 0, fontVariant: ["tabular-nums"], color: row.valueColor }}>
                  {row.valueLabel ?? formatCurrency(row.value)}
                </Txt>
              </View>
              <View style={{ height: 8, borderRadius: tokens.radius.full, backgroundColor: t.muted, overflow: "hidden" }}>
                <View
                  style={{
                    height: "100%", borderRadius: tokens.radius.full, backgroundColor: row.color ?? t.chart1,
                    width: `${max > 0 ? Math.max((Math.abs(row.value) / max) * 100, 1) : 0}%`,
                  }}
                />
              </View>
              {row.detail ? (
                typeof row.detail === "string"
                  ? <Txt size="xs" tone="muted" style={{ fontVariant: ["tabular-nums"] }}>{row.detail}</Txt>
                  : row.detail
              ) : null}
            </>
          );
          const press = row.onPress ?? (onSelect ? () => onSelect(row.key) : undefined);
          const body = press ? (
            <Pressable
              accessibilityRole={row.onPress ? "link" : "button"} onPress={press}
              style={({ pressed }) => ({
                marginHorizontal: -8, paddingHorizontal: 8, paddingVertical: 4, borderRadius: tokens.radius.lg, gap: 4,
                backgroundColor: pressed ? alpha(t.muted, 0.6) : "transparent",
              })}
            >
              {content}
            </Pressable>
          ) : (
            <View style={{ gap: 4 }}>{content}</View>
          );
          return row.action ? (
            <View key={row.key} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ flex: 1, minWidth: 0 }}>{body}</View>
              {row.action}
            </View>
          ) : (
            <View key={row.key}>{body}</View>
          );
        })}
      </View>
      {rows.length > limit ? (
        <Button
          variant="ghost" size="sm" style={{ height: 44, alignSelf: "flex-start" }}
          onPress={() => setExpanded(!expanded)}
        >
          {expanded ? "Mostra meno" : `Mostra tutti (${rows.length})`}
        </Button>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- AnimatedNumber

/**
 * useCountUp della web: dal valore mostrato prima al nuovo in 900ms con 1 - (1 - p)^3, un
 * aggiornamento per frame; al primo render parte da 0. Con "riduci animazioni" va subito al valore.
 */
export function useCountUp(value: number): number {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(() => (reduced ? value : 0));
  const from = useRef(0);
  useEffect(() => {
    if (reduced) {
      from.current = value;
      return;
    }
    const start = from.current;
    const began = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - began) / DURATION.count);
      const current = start + (value - start) * (1 - (1 - p) ** 3);
      from.current = current;
      setShown(p < 1 ? current : value);
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, reduced]);
  return reduced ? value : shown;
}

/** Numero formattato con il conteggio di useCountUp, dentro un Txt. */
export function AnimatedNumber({ value, format, ...props }: ComponentProps<typeof Txt> & { value: number; format: (v: number) => string }) {
  return <Txt {...props}>{format(useCountUp(value))}</Txt>;
}
