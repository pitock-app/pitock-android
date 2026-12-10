import { useState, type ComponentType } from "react";
import { ScrollView, View } from "react-native";
import Animated, { useAnimatedProps, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop, Text as SvgText, TSpan } from "react-native-svg";
import { compact } from "@/ui/dash";
import { EASING } from "@/ui/motion";
import { useTheme } from "@/ui/theme";
import { Txt } from "@/ui/components";
import { money } from "@/lib/format";
import type { Flow } from "@/lib/bank";

// min-w-[36rem], nodeWidth 10, nodePadding 18, margin { top 8, right 150, bottom 8, left 150 }
const MIN_W = 576, NODE_W = 10, PAD = 18, MARGIN = 150, MARGIN_Y = 8;

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedRect = Animated.createAnimatedComponent(Rect);
const AnimatedText = Animated.createAnimatedComponent(SvgText);

/** Opacità che passa da "attivo" ad "attenuato" in 200ms (duration-200, curva standard). */
function Dim({
  as: C, prop, on, off, keys, from, to, progress, ...rest
}: {
  as: ComponentType<any>; prop: string; on: number; off: number; keys: string[];
  from: string | null; to: string | null; progress: { value: number };
  [key: string]: unknown;
}) {
  const df = from !== null && !keys.includes(from) ? 1 : 0;
  const dt = to !== null && !keys.includes(to) ? 1 : 0;
  const animatedProps = useAnimatedProps(() => {
    const v = df + (dt - df) * progress.value;
    return { [prop]: on + (off - on) * v };
  });
  return <C animatedProps={animatedProps} {...rest} />;
}

/** Sankey a più colonne (entrate → conti → spese). Come sul sito, un collegamento che chiude un giro è scartato. */
export function AccountSankey({
  flows, accounts, income, spending,
}: { flows: Flow[]; accounts: string[]; income: string; spending: string }) {
  const t = useTheme();
  const [width, setWidth] = useState(MIN_W);
  // Nodo toccato: gli altri si attenuano (come l'hover della web); un secondo tocco o il fondo lo tolgono.
  const [hov, setHov] = useState<{ from: string | null; to: string | null }>({ from: null, to: null });
  const progress = useSharedValue(1);
  const touch = (k: string | null) => {
    setHov({ from: hov.to, to: hov.to === k ? null : k });
    progress.value = 0;
    progress.value = withTiming(1, { duration: 200, easing: EASING.standard });
  };
  const W = Math.max(MIN_W, width);
  // Più grandi per primi; scarta quelli che chiudono un ciclo.
  const out = new Map<string, string[]>();
  const reaches = (from: string, to: string, seen = new Set<string>()): boolean =>
    from === to || (out.get(from) ?? []).some((n) => !seen.has(n) && (seen.add(n), reaches(n, to, seen)));
  const kept = flows.filter((f) => {
    if (reaches(f.to, f.from)) return false;
    out.set(f.from, [...(out.get(f.from) ?? []), f.to]);
    return true;
  });
  if (!kept.length) return <Txt tone="muted">Nessun movimento tra conti, entrate o spese nel periodo.</Txt>;

  const keys = [...new Set(kept.flatMap((f) => [f.from, f.to]))];
  // Colonna = percorso più lungo dall'inizio; le spese stanno sempre nell'ultima.
  const col = new Map<string, number>(keys.map((k) => [k, 0]));
  for (let i = 0; i < keys.length; i++) for (const f of kept) col.set(f.to, Math.max(col.get(f.to)!, col.get(f.from)! + 1));
  const last = Math.max(...col.values());
  if (keys.includes(spending)) col.set(spending, last);
  const inV = new Map<string, number>(), outV = new Map<string, number>();
  for (const f of kept) {
    outV.set(f.from, (outV.get(f.from) ?? 0) + f.value);
    inV.set(f.to, (inV.get(f.to) ?? 0) + f.value);
  }
  const size = (k: string) => Math.max(inV.get(k) ?? 0, outV.get(k) ?? 0);
  const H = Math.max(240, Math.min(480, keys.length * 56));
  const inner = H - 2 * MARGIN_Y;
  const colKeys = Array.from({ length: last + 1 }, (_, c) =>
    keys.filter((k) => col.get(k) === c).sort((a, b) => size(b) - size(a)),
  );
  const scale = Math.min(...colKeys.map((ks) => (inner - PAD * Math.max(ks.length - 1, 0)) / (ks.reduce((s, k) => s + size(k), 0) || 1)));
  const x = (c: number) => MARGIN + (last ? (c / last) * (W - 2 * MARGIN - NODE_W) : 0);
  const pos = new Map<string, { y: number; h: number }>();
  for (const ks of colKeys) {
    let y = 0;
    for (const k of ks) {
      const h = Math.max(size(k) * scale, 2);
      pos.set(k, { y, h });
      y += h + PAD;
    }
  }
  const color = (k: string) => {
    const i = accounts.indexOf(k);
    return k !== income && k !== spending && i >= 0 && i < t.series.length ? t.series[i]! : t.muted;
  };
  const curOut = new Map<string, number>(), curIn = new Map<string, number>();
  return (
    <ScrollView
      horizontal showsHorizontalScrollIndicator={false} overScrollMode="never"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      <View accessible accessibilityRole="image" accessibilityLabel="Come si spostano i soldi tra i conti">
        <Svg width={W} height={H}>
          <Rect x={0} y={0} width={W} height={H} fill="transparent" onPress={() => hov.to !== null && touch(null)} />
          <Defs>
            {kept.map((f, i) => (
              <LinearGradient key={i} id={`af${i}`} gradientUnits="userSpaceOnUse" x1={x(col.get(f.from)!) + NODE_W} x2={x(col.get(f.to)!)} y1={0} y2={0}>
                <Stop offset="0" stopColor={color(f.from)} />
                <Stop offset="1" stopColor={color(f.to)} />
              </LinearGradient>
            ))}
          </Defs>
          {kept.map((f, i) => {
            const a = pos.get(f.from)!, b = pos.get(f.to)!, hh = Math.max(f.value * scale, 1);
            const ya = MARGIN_Y + a.y + (curOut.get(f.from) ?? 0) + hh / 2, yb = MARGIN_Y + b.y + (curIn.get(f.to) ?? 0) + hh / 2;
            curOut.set(f.from, (curOut.get(f.from) ?? 0) + hh);
            curIn.set(f.to, (curIn.get(f.to) ?? 0) + hh);
            const x0 = x(col.get(f.from)!) + NODE_W, x1 = x(col.get(f.to)!), mx = (x0 + x1) / 2;
            return (
              <Dim
                key={i} as={AnimatedPath} prop="strokeOpacity" on={0.45} off={0.08} keys={[f.from, f.to]}
                from={hov.from} to={hov.to} progress={progress}
                d={`M${x0},${ya} C${mx},${ya} ${mx},${yb} ${x1},${yb}`} fill="none"
                stroke={`url(#af${i})`} strokeWidth={hh}
              />
            );
          })}
          {keys.map((k) => {
            const p = pos.get(k)!, c = col.get(k)!, left = k === income;
            const dim = { keys: [k], from: hov.from, to: hov.to, progress };
            return (
              <G key={k}>
                <Dim
                  as={AnimatedRect} prop="opacity" on={1} off={0.35} {...dim}
                  x={x(c)} y={MARGIN_Y + p.y} width={NODE_W} height={p.h} rx={3} fill={color(k)}
                  onPress={() => touch(k)}
                />
                <Dim
                  as={AnimatedText} prop="opacity" on={1} off={0.4} {...dim}
                  x={left ? x(c) - 8 : x(c) + NODE_W + 8} y={MARGIN_Y + p.y + p.h / 2 + 4} fontSize={12}
                  fontFamily="sans-serif" textAnchor={left ? "end" : "start"} fill={t.text}
                >
                  <TSpan fontWeight="600">{k}</TSpan>
                  <TSpan dx={6} fill={t.muted}>{compact(size(k))}</TSpan>
                </Dim>
              </G>
            );
          })}
        </Svg>
      </View>
    </ScrollView>
  );
}

export const flowRows = (flows: Flow[]) => [["Da", "A", "Importo"], ...flows.map((f) => [f.from, f.to, money(f.value)])];
