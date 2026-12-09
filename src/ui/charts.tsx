import { useMemo, useState } from "react";
import { PanResponder, Pressable, View } from "react-native";
import Svg, { Circle, Path, Polyline } from "react-native-svg";
import { money, percent } from "@/lib/format";
import { Button, Txt } from "./components";
import { useTheme } from "./theme";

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
