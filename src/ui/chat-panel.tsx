import { useEffect, useRef, useState } from "react";
import { Keyboard, Linking, ScrollView, View, type GestureResponderEvent } from "react-native";
import Animated, { useAnimatedProps, useReducedMotion, useSharedValue, withDelay, withTiming, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Line as SvgLine, Path, Polyline, Rect } from "react-native-svg";
import { Button, DataTable, Details, ErrorText, Input, Txt } from "@/ui/components";
import { AXIS, ChartTooltip, GridLines, XAxisLabels, YAxisLabels, niceTicks } from "@/ui/charts";
import { Icon } from "@/ui/icons";
import { CHART_PIE_BEGIN, DURATION, EASING, PULSE } from "@/ui/motion";
import { useTheme } from "@/ui/theme";
import { tokens } from "@/ui/tokens";
import type { Schemas } from "@/lib/api";
import { MAX_CHARS, useChat } from "@/lib/chat-store";
import { LEGAL_URL } from "@/lib/legal";
import { formatCompactCurrency, formatCurrency, formatPeriodKey } from "@/lib/shared/format";

const EXAMPLES = [
  "Quanto ho speso di carne questo mese?",
  "Come si dividono le mie spese per categoria quest'anno?",
  "Quanto ho speso al mese negli ultimi 6 mesi?",
  "Dove faccio la spesa più spesso?",
];
const AI_NOTICE =
  "Le domande e i dati di spesa necessari alla risposta vanno a un provider di IA. Non inserire dati sanitari o di altre persone. ";
const PIE_SLICES = 5;
const MONTH = /^\d{4}-\d{2}$/;
const label = (v: string) => (MONTH.test(v) ? formatPeriodKey(v, "short") : v);
type Chart = Schemas["ChatChart"];
type PlotProps = { chart: Chart; width: number; height: number };

// shortcut: colore cursore recharts, spostarlo in tokens quando si consolida charts.tsx
const CURSOR = "#ccc";
const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedPolyline = Animated.createAnimatedComponent(Polyline);
type Tip = { x: number; y: number; index: number } | null;

/** Progresso 0→1 dell'animazione d'ingresso di recharts (nessuna animazione con "riduci animazioni"). */
function useProgress(duration: number, delay = 0) {
  const reduced = useReducedMotion();
  const p = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!reduced) p.value = withDelay(delay, withTiming(1, { duration, easing: EASING.css }));
  }, [reduced, p, duration, delay]);
  return p;
}

/** Tocco o trascinamento sul grafico: posizione del dito nel suo sistema di coordinate. */
function touchable(set: (x: number, y: number) => void) {
  const on = (e: GestureResponderEvent) => set(e.nativeEvent.locationX, e.nativeEvent.locationY);
  return { onTouchStart: on, onTouchMove: on };
}

const tipRow = (value: number, color: string, text: string) => ({
  label: text, items: [{ name: "Importo", value: formatCurrency(value), color }],
});

function Bar({ x0, y, w, bh, fill, p }: { x0: number; y: number; w: number; bh: number; fill: string; p: SharedValue<number> }) {
  const props = useAnimatedProps(() => {
    const cw = w * p.value;
    const r = Math.min(4, cw, bh / 2);
    return { d: `M${x0} ${y} H${x0 + cw - r} A${r} ${r} 0 0 1 ${x0 + cw} ${y + r} V${y + bh - r} A${r} ${r} 0 0 1 ${x0 + cw - r} ${y + bh} H${x0} Z` };
  });
  return <AnimatedPath animatedProps={props} fill={fill} />;
}

/** Barre orizzontali di ChatChart: YAxis categoria larga 110, margin right 8, barre chart-2 con raggio destro 4. */
function HBars({ chart, width, height }: PlotProps) {
  const t = useTheme();
  const p = useProgress(DURATION.chartBar);
  const [tip, setTip] = useState<Tip>(null);
  const x0 = 110;
  const x1 = width - 8;
  const top = niceTicks(Math.max(...chart.points.map((q) => q.value), 0)).at(-1) || 1;
  const band = height / chart.points.length;
  const bh = band * 0.8; // barCategoryGap 10%
  const sel = tip ? chart.points[tip.index]! : null;
  return (
    <View
      {...touchable((x, y) => setTip({ x, y, index: Math.min(chart.points.length - 1, Math.max(0, Math.floor(y / band))) }))}
      style={{ width, height }}
    >
      <Svg width={width} height={height}>
        {tip ? <Rect x={x0} y={band * tip.index} width={x1 - x0} height={band} fill={CURSOR} fillOpacity={0.5} /> : null}
        <YAxisLabels
          ticks={chart.points.map((_, i) => i)} y={(i) => band * (i + 0.5)} width={x0}
          format={(i) => label(chart.points[i]!.label)}
        />
        {chart.points.map((q, i) => (
          <Bar key={i} p={p} x0={x0} y={band * i + band * 0.1} bh={bh} w={(Math.max(q.value, 0) / top) * (x1 - x0)} fill={t.chart2} />
        ))}
      </Svg>
      <ChartTooltip
        point={tip && { x: tip.x, y: tip.y }} area={{ x: x0, y: 0, width: x1 - x0, height }}
        {...tipRow(sel?.value ?? 0, t.chart2, label(sel?.label ?? ""))}
      />
    </View>
  );
}

/** Linea di ChatChart: margin top 8 right 8, YAxis 56, XAxis 30, griglia orizzontale, punti r3 pieni di bianco (dot di recharts). */
function Lines({ chart, width, height }: PlotProps) {
  const t = useTheme();
  const p = useProgress(DURATION.chart);
  const [tip, setTip] = useState<Tip>(null);
  const n = chart.points.length;
  const x0 = AXIS.yWidth;
  const x1 = width - 8;
  const base = height - AXIS.xHeight;
  const ticks = niceTicks(Math.max(...chart.points.map((q) => q.value), 0));
  const top = ticks.at(-1) || 1;
  const y = (v: number) => base - (v / top) * (base - 8);
  const x = (i: number) => (n > 1 ? x0 + (i * (x1 - x0)) / (n - 1) : (x0 + x1) / 2);
  const length = chart.points.reduce((s, q, i) => (i ? s + Math.hypot(x(i) - x(i - 1), y(q.value) - y(chart.points[i - 1]!.value)) : 0), 0);
  const props = useAnimatedProps(() => ({ strokeDasharray: [length * p.value, length] }));
  const sel = tip ? chart.points[tip.index]! : null;
  return (
    <View
      {...touchable((tx, ty) => setTip({ x: tx, y: ty, index: n > 1 ? Math.min(n - 1, Math.max(0, Math.round(((tx - x0) / (x1 - x0)) * (n - 1)))) : 0 }))}
      style={{ width, height }}
    >
      <Svg width={width} height={height}>
        <GridLines ys={ticks.map(y)} x1={x0} x2={x1} />
        {tip ? <SvgLine x1={x(tip.index)} x2={x(tip.index)} y1={8} y2={base} stroke={CURSOR} strokeWidth={1} /> : null}
        <YAxisLabels ticks={ticks} y={y} format={formatCompactCurrency} />
        <XAxisLabels
          axisLine x1={x0} x2={x1} top={base}
          // recharts non lascia uscire l'ultima etichetta dal grafico: ~5,5 dp per carattere
          items={chart.points.map((q, i) => ({ x: Math.min(x(i), width - label(q.label).length * 2.75), label: label(q.label) }))}
        />
        <AnimatedPolyline animatedProps={props} points={chart.points.map((q, i) => `${x(i)},${y(q.value)}`).join(" ")} fill="none" stroke={t.chart2} strokeWidth={2} />
        {chart.points.map((q, i) =>
          tip?.index === i ? (
            <Circle key={i} cx={x(i)} cy={y(q.value)} r={4} fill={t.chart2} stroke={tokens.palette.white} strokeWidth={2} />
          ) : (
            <Circle key={i} cx={x(i)} cy={y(q.value)} r={3} fill={tokens.palette.white} stroke={t.chart2} strokeWidth={2} />
          ),
        )}
      </Svg>
      <ChartTooltip
        point={tip && { x: x(tip.index), y: y(sel!.value) }} area={{ x: x0, y: 8, width: x1 - x0, height: base - 8 }}
        {...tipRow(sel?.value ?? 0, t.chart2, label(sel?.label ?? ""))}
      />
    </View>
  );
}

function arc(cx: number, cy: number, R: number, r: number, f0: number, f1: number) {
  "worklet";
  const pt = (rad: number, f: number) => `${cx + rad * Math.cos(f * 2 * Math.PI)} ${cy - rad * Math.sin(f * 2 * Math.PI)}`;
  const big = f1 - f0 > 0.5 ? 1 : 0;
  return `M${pt(R, f0)} A${R} ${R} 0 ${big} 0 ${pt(R, f1)} L${pt(r, f1)} A${r} ${r} 0 ${big} 1 ${pt(r, f0)} Z`;
}

function Slice({ f0, f1, fill, p, cx, cy, R, r }: { f0: number; f1: number; fill: string; p: SharedValue<number>; cx: number; cy: number; R: number; r: number }) {
  const props = useAnimatedProps(() => ({ d: arc(cx, cy, R, r, f0 * p.value, Math.min(f1, 0.99999) * p.value) }));
  return <AnimatedPath animatedProps={props} fill={fill} stroke={tokens.palette.white} />;
}

/** Torta ad anello: prime 5 fette (series-1…5) più "Altri" (muted-foreground), da ore 3 in senso antiorario, bordo bianco. */
function Donut({ chart, width, height }: PlotProps) {
  const t = useTheme();
  const p = useProgress(DURATION.chart, CHART_PIE_BEGIN);
  const [tip, setTip] = useState<Tip>(null);
  const sorted = [...chart.points].sort((a, b) => b.value - a.value).filter((q) => q.value > 0);
  const rest = sorted.slice(PIE_SLICES).reduce((s, q) => s + q.value, 0);
  const slices = [
    ...sorted.slice(0, PIE_SLICES).map((q, i) => ({ ...q, color: t.series[i]! })),
    ...(rest > 0 ? [{ label: "Altri", value: rest, color: t.mutedForeground }] : []),
  ];
  const total = slices.reduce((s, q) => s + q.value, 0);
  const cx = width / 2;
  const cy = height / 2;
  const R = Math.min(width, height) / 2 - 5; // margin 5 di PieChart
  const r = R * 0.55;
  let acc = 0;
  const bounds = slices.map((s) => [acc / total, (acc += s.value) / total] as const);
  const hit = (tx: number, ty: number) => {
    const rad = Math.hypot(tx - cx, cy - ty);
    const f = (Math.atan2(cy - ty, tx - cx) / (2 * Math.PI) + 1) % 1;
    const index = bounds.findIndex(([a, b]) => f >= a && f < b);
    setTip(rad >= r && rad <= R && index >= 0 ? { x: tx, y: ty, index } : null);
  };
  const sel = tip ? slices[tip.index]! : null;
  return (
    <View {...touchable(hit)} style={{ width, height }}>
      <Svg width={width} height={height}>
        {slices.map((s, i) => <Slice key={i} p={p} f0={bounds[i]![0]} f1={bounds[i]![1]} fill={s.color} cx={cx} cy={cy} R={R} r={r} />)}
      </Svg>
      <ChartTooltip
        point={tip && { x: tip.x, y: tip.y }} area={{ x: 0, y: 0, width, height }}
        {...tipRow(sel?.value ?? 0, sel?.color ?? t.chart2, label(sel?.label ?? ""))}
      />
    </View>
  );
}

/** ChatChart della web: figure bg-card border rounded-lg p-3 gap-2, didascalia sm medium, grafico, "Mostra i dati". */
function ChatChart({ chart }: { chart: Chart }) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const height = chart.type === "bar" ? Math.min(40 + chart.points.length * 28, 320) : 200;
  const Plot = chart.type === "pie" ? Donut : chart.type === "line" ? Lines : HBars;
  return (
    <View
      style={{
        backgroundColor: t.card, borderWidth: 1, borderColor: t.border, borderRadius: tokens.radius.lg,
        padding: 12, gap: 8,
      }}
    >
      <Txt size="sm" weight="medium">{chart.title}</Txt>
      <View
        accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height }}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      >
        {width > 0 && chart.points.length > 0 ? <Plot chart={chart} width={width} height={height} /> : null}
      </View>
      <Details summary="Mostra i dati" size="xs" minHeight={0}>
        <DataTable
          headers={["Voce", "Importo"]}
          rows={chart.points.map((p, i) => ({ key: `${i}-${p.label}`, cells: [label(p.label), formatCurrency(p.value)] }))}
        />
      </Details>
    </View>
  );
}

/** Contenuto del pannello chat (ChatPanel della web), mostrato dentro ChatDialog. */
export function ChatPanel() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { messages, busy, error } = useChat();
  const [text, setText] = useState("");
  const [keyboard, setKeyboard] = useState(0);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const stick = useRef(true);
  // Come scrollIntoView della web: in fondo (istantaneo) quando cambiano messaggi o attesa, non a ogni layout.
  useEffect(() => {
    stick.current = true;
    const id = setTimeout(() => (stick.current = false), 400);
    return () => clearTimeout(id);
  }, [messages.length, busy, error]);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", (e) => setKeyboard(e.endCoordinates.height));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboard(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const send = () => {
    if (!text.trim() || busy) return;
    useChat.ask(text);
    setText("");
  };
  return (
    <View style={{ flex: 1, backgroundColor: t.popover, paddingBottom: keyboard ? keyboard + insets.bottom : 0 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 8, padding: 16, paddingRight: 56, borderBottomWidth: 1, borderBottomColor: t.border }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt weight="medium" style={{ lineHeight: 16 }}>Chiedi a Pitock</Txt>
          <Txt size="sm" tone="muted">Domande sulle tue spese. I numeri vengono dai tuoi scontrini.</Txt>
          <Txt size="xs" tone="muted">
            {AI_NOTICE}
            <Txt
              size="xs" tone="muted" accessibilityRole="link" style={{ textDecorationLine: "underline" }}
              onPress={() => void Linking.openURL(`${LEGAL_URL}#uso`)}
            >
              Come usiamo l'IA
            </Txt>
          </Txt>
        </View>
        {messages.length ? (
          <Button variant="ghost" size="icon" icon="trash" accessibilityLabel="Cancella la conversazione" onPress={useChat.clear} style={{ width: 44, height: 44 }} />
        ) : null}
      </View>
      <ScrollView
        ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}
        overScrollMode="never" keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => stick.current && scroll.current?.scrollToEnd({ animated: false })}
        onScrollBeginDrag={() => (stick.current = false)}
      >
        {messages.length === 0 ? (
          <View style={{ gap: 12 }}>
            <Txt size="sm" tone="muted">Prova a chiedere:</Txt>
            <View style={{ gap: 8 }}>
              {EXAMPLES.map((q) => (
                <Button key={q} variant="outline" onPress={() => useChat.ask(q)} style={{ height: undefined, minHeight: 44 }}>
                  <Txt size="sm" weight="medium" style={{ flex: 1, paddingVertical: 11 }}>{q}</Txt>
                </Button>
              ))}
            </View>
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {messages.map((m, i) =>
              m.role === "user" ? (
                <View key={i} style={{ alignSelf: "flex-end", maxWidth: "85%", backgroundColor: t.brand, borderRadius: 18, borderBottomRightRadius: 6, paddingHorizontal: 12, paddingVertical: 8 }}>
                  <Txt size="sm" selectable style={{ color: t.brandForeground }}>{m.content}</Txt>
                </View>
              ) : (
                <View key={i} style={{ alignSelf: "flex-start", maxWidth: "100%", gap: 8 }}>
                  <View style={{ backgroundColor: t.muted, borderRadius: 18, borderBottomLeftRadius: 6, paddingHorizontal: 12, paddingVertical: 8 }}>
                    <Txt size="sm" selectable>{m.content}</Txt>
                  </View>
                  {m.grounded === false ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                      <Icon name="shield-alert" size={14} color={t.mutedForeground} />
                      <Txt size="xs" tone="muted" style={{ flexShrink: 1 }}>Risposta senza numeri: non è stato possibile verificarli sui dati.</Txt>
                    </View>
                  ) : null}
                  {m.charts?.map((chart, c) => <ChatChart key={c} chart={chart} />)}
                </View>
              ),
            )}
          </View>
        )}
        {busy ? (
          <Animated.View style={[{ marginTop: 12 }, PULSE]}>
            <Txt size="sm" tone="muted">Sto controllando i tuoi scontrini…</Txt>
          </Animated.View>
        ) : null}
        {error ? (
          <View style={{ marginTop: 12, gap: 8, alignItems: "flex-start" }}>
            <ErrorText error={error} />
            <Button variant="outline" size="sm" onPress={useChat.retry} style={{ height: 44 }}>Riprova</Button>
          </View>
        ) : null}
      </ScrollView>
      {/* form della web: p-3, pb-[max(0.75rem,env(safe-area-inset-bottom))] (senza tastiera) */}
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, padding: 12, paddingBottom: keyboard ? 12 : Math.max(12, insets.bottom), borderTopWidth: 1, borderTopColor: t.border }}>
        <Input
          multiline value={text} onChangeText={setText} maxLength={MAX_CHARS}
          placeholder="Scrivi una domanda…" accessibilityLabel="La tua domanda"
          submitBehavior="submit" onSubmitEditing={send} style={{ flex: 1, minHeight: 44, maxHeight: 128 }}
        />
        <Button icon="send-horizontal" accessibilityLabel="Invia" disabled={busy || !text.trim()} onPress={send} size="icon" style={{ width: 44, height: 44 }} />
      </View>
    </View>
  );
}
