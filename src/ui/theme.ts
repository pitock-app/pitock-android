import * as SystemUI from "expo-system-ui";
import { Appearance, useColorScheme } from "react-native";
import { alpha, tokens, type ColorScheme, type ColorTokens } from "./tokens";

/**
 * Colori del tema corrente: i token web (`background`, `mutedForeground`, …) più gli alias
 * che le schermate usano oggi (`bg`, `text`, `muted`, …), tutti ricavati dai token.
 * Il tema segue `Appearance`, che `src/lib/preferences.ts` imposta con la scelta salvata.
 */
function build(scheme: ColorScheme) {
  const c: ColorTokens = tokens.colors[scheme];
  return {
    scheme,
    ...c,
    // alias storici
    bg: c.background,
    text: c.foreground,
    muted: c.mutedForeground,
    soft: c.muted,
    onPrimary: c.primaryForeground,
    onBrand: c.brandForeground,
    danger: c.destructive,
    good: c.saving,
    warn: c.ring,
    // bg-brand/16 (.dash-section-icon), bg-destructive/10 (light) e /20 (dark) come Button e Badge
    brandSoft: alpha(c.brand, 0.16),
    dangerSoft: alpha(c.destructive, scheme === "dark" ? 0.2 : 0.1),
    series: [c.series1, c.series2, c.series3, c.series4, c.series5, c.series6],
    avoid: { essenziale: c.avoidEssenziale, utile: c.avoidUtile, superfluo: c.avoidSuperfluo },
  };
}
const themes = { light: build("light"), dark: build("dark") };

export type Theme = ReturnType<typeof build>;

export function useTheme(): Theme {
  return themes[useColorScheme() === "dark" ? "dark" : "light"];
}

/** Raggi del sito: rounded-lg (controlli) e rounded-xl (card). */
export const RADIUS = { control: tokens.radius.lg, card: tokens.radius.xl };

// Fondo della finestra (dietro le schermate, durante tastiera e transizioni) = theme-color della web.
// Qui e non nel layout radice, che è protetto: questo modulo è importato all'avvio.
const syncWindow = (scheme: string | null | undefined) =>
  void SystemUI.setBackgroundColorAsync(tokens.themeColor[scheme === "dark" ? "dark" : "light"]).catch(() => undefined);
syncWindow(Appearance.getColorScheme());
Appearance.addChangeListener(({ colorScheme }) => syncWindow(colorScheme));
