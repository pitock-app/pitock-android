import { useColorScheme } from "react-native";

/** Gli stessi colori del sito (pitock-web/src/app/globals.css): inchiostro e ambra. */
const light = {
  bg: "#f8fafc", card: "#ffffff", text: "#1e293b", muted: "#475569", border: "#e2e8f0",
  input: "#cbd5e1", primary: "#1e293b", onPrimary: "#f8fafc", soft: "#f1f5f9",
  brand: "#e8901a", onBrand: "#1e293b", brandSoft: "#fdf3e6", danger: "#b91c1c",
  dangerSoft: "#fbe9e9", good: "#15803d", warn: "#b45309",
  series: ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#4a3aa7"],
  avoid: { essenziale: "#f0a070", utile: "#d95926", superfluo: "#8a3010" },
};
const dark: typeof light = {
  bg: "#0f172a", card: "#1e293b", text: "#f1f5f9", muted: "#94a3b8", border: "#2c3647",
  input: "#3a4456", primary: "#f1f5f9", onPrimary: "#1e293b", soft: "#334155",
  brand: "#f0a33a", onBrand: "#0f172a", brandSoft: "#3b2f1f", danger: "#fca5a5",
  dangerSoft: "#3a2730", good: "#4ade80", warn: "#f0a33a",
  series: ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#9085e9"],
  avoid: { essenziale: "#a8461b", utile: "#e8743f", superfluo: "#fbc29c" },
};

/** Raggi del sito: --radius 10px, card rounded-xl. */
export const RADIUS = { control: 10, card: 14 };

export function useTheme() {
  return useColorScheme() === "dark" ? dark : light;
}
export type Theme = typeof light;
