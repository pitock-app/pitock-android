import { useColorScheme } from "react-native";

const light = {
  bg: "#f6f5f1", card: "#ffffff", text: "#1c2320", muted: "#5b6661", border: "#d9ddd8",
  primary: "#12664f", onPrimary: "#ffffff", soft: "#e0efe9", danger: "#b3261e",
  good: "#12664f", warn: "#8a5a00",
};
const dark: typeof light = {
  bg: "#101513", card: "#1a211e", text: "#eef2ef", muted: "#a5b0aa", border: "#35403b",
  primary: "#6fd3b0", onPrimary: "#06251b", soft: "#1f3a31", danger: "#ffb4ab",
  good: "#6fd3b0", warn: "#f2c06b",
};

/** Colori delle serie, distinguibili su sfondo chiaro e scuro. */
export const SERIES = ["#2a9d7c", "#d9822b", "#5b7fd6", "#c2528b", "#8a9a2f", "#7d8b85"];

export function useTheme() {
  return useColorScheme() === "dark" ? dark : light;
}
export type Theme = typeof light;
