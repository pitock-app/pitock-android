import { ScrollView, View } from "react-native";
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop, Text as SvgText } from "react-native-svg";
import { compact } from "@/ui/dash";
import { useTheme } from "@/ui/theme";
import { Txt } from "@/ui/components";
import { money } from "@/lib/format";
import type { Flow } from "@/lib/bank";

const W = 560, NODE_W = 10, PAD = 18, MARGIN = 130;

/** Sankey a più colonne (entrate → conti → spese). Come sul sito, un collegamento che chiude un giro è scartato. */
export function AccountSankey({
  flows, accounts, income, spending,
}: { flows: Flow[]; accounts: string[]; income: string; spending: string }) {
  const t = useTheme();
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
  const colKeys = Array.from({ length: last + 1 }, (_, c) =>
    keys.filter((k) => col.get(k) === c).sort((a, b) => size(b) - size(a)),
  );
  const scale = Math.min(...colKeys.map((ks) => (H - PAD * Math.max(ks.length - 1, 0)) / (ks.reduce((s, k) => s + size(k), 0) || 1)));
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
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View accessible accessibilityRole="image" accessibilityLabel="Come si spostano i soldi tra i conti">
        <Svg width={W} height={H + 8}>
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
            const ya = 4 + a.y + (curOut.get(f.from) ?? 0) + hh / 2, yb = 4 + b.y + (curIn.get(f.to) ?? 0) + hh / 2;
            curOut.set(f.from, (curOut.get(f.from) ?? 0) + hh);
            curIn.set(f.to, (curIn.get(f.to) ?? 0) + hh);
            const x0 = x(col.get(f.from)!) + NODE_W, x1 = x(col.get(f.to)!), mx = (x0 + x1) / 2;
            return (
              <Path key={i} d={`M${x0},${ya} C${mx},${ya} ${mx},${yb} ${x1},${yb}`} fill="none"
                stroke={`url(#af${i})`} strokeWidth={hh} strokeOpacity={0.45} />
            );
          })}
          {keys.map((k) => {
            const p = pos.get(k)!, c = col.get(k)!, left = c === 0 && last > 0;
            return (
              <G key={k}>
                <Rect x={x(c)} y={4 + p.y} width={NODE_W} height={p.h} rx={3} fill={color(k)} />
                <SvgText
                  x={left ? x(c) - 8 : x(c) + NODE_W + 8} y={4 + p.y + p.h / 2 + 4} fontSize={12}
                  fontFamily="sans-serif" textAnchor={left ? "end" : "start"} fill={t.text}
                >
                  {`${k} ${compact(size(k))}`}
                </SvgText>
              </G>
            );
          })}
        </Svg>
      </View>
    </ScrollView>
  );
}

export const flowRows = (flows: Flow[]) => [["Da", "A", "Importo"], ...flows.map((f) => [f.from, f.to, money(f.value)])];
