import * as SecureStore from "expo-secure-store";
import { Appearance } from "react-native";

export type ThemePreference = "system" | "light" | "dark";
const THEME_KEY = "pitock.theme";

export function readTheme(): ThemePreference {
  try {
    const saved = SecureStore.getItem(THEME_KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    return "system";
  }
}

export function applyTheme(theme: ThemePreference) {
  Appearance.setColorScheme(theme === "system" ? "auto" : theme);
}

export function saveTheme(theme: ThemePreference) {
  applyTheme(theme);
  void SecureStore.setItemAsync(THEME_KEY, theme).catch(() => undefined);
}

export interface DashboardLayout {
  order: string[];
  closed: string[];
}
const LAYOUT_KEY = "pitock.dashboard";
const isStrings = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === "string");

export function readLayout(): DashboardLayout {
  try {
    const saved = JSON.parse(SecureStore.getItem(LAYOUT_KEY) ?? "{}") as Partial<DashboardLayout>;
    return {
      order: isStrings(saved.order) ? saved.order : [],
      closed: isStrings(saved.closed) ? saved.closed : [],
    };
  } catch {
    return { order: [], closed: [] };
  }
}

export function saveLayout(layout: DashboardLayout) {
  void SecureStore.setItemAsync(LAYOUT_KEY, JSON.stringify(layout)).catch(() => undefined);
}
