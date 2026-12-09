import type { ColorValue } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

type Shape = string | { c: [number, number, number] } | { r: [number, number, number, number, number] };

/** Le icone lucide del sito (viewBox 24, tratto 2), ridisegnate con react-native-svg. */
const ICONS = {
  dashboard: [
    { r: [3, 3, 7, 9, 1] }, { r: [14, 3, 7, 5, 1] }, { r: [14, 12, 7, 9, 1] }, { r: [3, 16, 7, 5, 1] },
  ],
  chat: ["M7.9 20A9 9 0 1 0 4 16.1L2 22Z"],
  plus: ["M5 12h14", "M12 5v14"],
  receipt: [
    "M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z",
    "M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8",
    "M12 17.5v-11",
  ],
  landmark: ["M3 22h18", "M6 18v-7", "M10 18v-7", "M14 18v-7", "M18 18v-7", "M12 2l8 5H4z"],
  user: [{ c: [12, 8, 5] }, "M20 21a8 8 0 0 0-16 0"],
  calendar: [{ r: [3, 4, 18, 18, 2] }, "M16 2v4", "M8 2v4", "M3 10h18"],
  camera: [
    "M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z",
    { c: [12, 13, 3] },
  ],
  file: [
    "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z",
    "M14 2v4a2 2 0 0 0 2 2h4",
  ],
  pencil: [
    "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z",
    "m15 5 4 4",
  ],
  chevron: ["m9 18 6-6-6-6"],
  inbox: [
    "M22 12h-6l-2 3h-4l-2-3H2",
    "M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z",
  ],
  check: [{ c: [12, 12, 10] }, "m9 12 2 2 4-4"],
  alert: [{ c: [12, 12, 10] }, "M12 8v4", "M12 16h.01"],
  clock: [{ c: [12, 12, 10] }, "M12 6v6l4 2"],
} satisfies Record<string, Shape[]>;

export type IconName = keyof typeof ICONS;

export function Icon({
  name, size = 20, color, strokeWidth = 2,
}: { name: IconName; size?: number; color: ColorValue; strokeWidth?: number }) {
  const stroke = { fill: "none", stroke: color, strokeWidth, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {(ICONS[name] as Shape[]).map((s, i) =>
        typeof s === "string" ? (
          <Path key={i} d={s} {...stroke} />
        ) : "c" in s ? (
          <Circle key={i} cx={s.c[0]} cy={s.c[1]} r={s.c[2]} {...stroke} />
        ) : (
          <Rect key={i} x={s.r[0]} y={s.r[1]} width={s.r[2]} height={s.r[3]} rx={s.r[4]} {...stroke} />
        ),
      )}
    </Svg>
  );
}
