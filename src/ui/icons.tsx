import { createElement, type ComponentType } from "react";
import type { ColorValue } from "react-native";
import Svg, { Circle, Ellipse, Line, Path, Polygon, Polyline, Rect } from "react-native-svg";
import { LUCIDE, type LucideName, type LucideNode } from "./lucide";

/** Nomi storici dell'app -> icona lucide della web. */
const ALIAS = {
  dashboard: "layout-dashboard",
  chat: "message-circle",
  user: "user-round",
  logout: "log-out",
  flask: "flask-conical",
  chevron: "chevron-right",
  check: "circle-check",
  refresh: "refresh-cw",
  external: "external-link",
  warning: "triangle-alert",
  alert: "circle-alert",
  chart: "chart-line",
} as const satisfies Record<string, LucideName>;

export type IconName = LucideName | keyof typeof ALIAS;

// I nodi lucide portano gli attributi SVG giusti per ciascun tag: il tipo comune basta.
const TAGS = { path: Path, circle: Circle, rect: Rect, line: Line, polyline: Polyline, polygon: Polygon, ellipse: Ellipse } as unknown as Record<LucideNode[0], ComponentType<Record<string, unknown>>>;

/**
 * Icone lucide-react della web, stessi nodi SVG (src/ui/lucide.ts, generato).
 * Default lucide: 24, stroke 2, linecap e linejoin round, fill none. `size-4` = 16, `size-5` = 20.
 */
export function Icon({
  name, size = 24, color, strokeWidth = 2,
}: { name: IconName; size?: number; color: ColorValue; strokeWidth?: number }) {
  const nodes = LUCIDE[name in ALIAS ? ALIAS[name as keyof typeof ALIAS] : (name as LucideName)];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {nodes.map(([tag, attrs], i) => createElement(TAGS[tag], { key: i, ...attrs }))}
    </Svg>
  );
}
