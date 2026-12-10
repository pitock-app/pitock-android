import { Image } from "expo-image";
import type { Tabs } from "expo-router";
import { useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { Keyboard, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Txt } from "./components";
import { Icon, type IconName } from "./icons";
import { useTheme } from "./theme";
import { alpha, tokens } from "./tokens";

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

const LOGO = { light: require("../../assets/logo.png"), dark: require("../../assets/logo-light.png") };

/** Logo della web: PNG (logo.png chiaro, logo-light.png scuro) + "Pitock" text-lg bold tracking-tight. */
export function Logo({ size = 32, withName = true }: { size?: number; withName?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Image source={LOGO[t.scheme]} style={{ width: size, height: size }} accessibilityIgnoresInvertColors />
      {withName ? <Txt size="lg" weight="bold" tracking="tight">Pitock</Txt> : null}
    </View>
  );
}

/**
 * Header mobile di AppShell: h-14, bg-background/95, border-b, px max(1rem, safe-area),
 * logo 28 a sinistra, account e tema a destra (gap-1). Sopra, l'area della barra di stato
 * col theme-color (come la TWA).
 * TODO(dep:expo-blur): `backdrop-blur` 8px; serve solo se il contenuto scorre sotto l'header
 * (header trasparente), oggi il contenuto parte sotto e il fondo al 95% è indistinguibile.
 */
export function AppHeader({ right }: { right?: ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top, backgroundColor: t.background, zIndex: tokens.zIndex.header }}>
      <View
        style={{
          height: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between",
          paddingLeft: Math.max(16, insets.left), paddingRight: Math.max(16, insets.right),
          backgroundColor: alpha(t.background, 0.95), borderBottomWidth: 1, borderBottomColor: t.border,
        }}
      >
        <Logo size={28} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, minWidth: 0 }}>{right}</View>
      </View>
    </View>
  );
}

type NavItem = { route: string; icon: IconName; primary?: boolean; /** Pulsante, non rotta, nella web: mai "attivo". */ button?: boolean };
/** navItems della web con l'assistente dopo Dashboard. */
const ITEMS: NavItem[] = [
  { route: "index", icon: "layout-dashboard" },
  { route: "chat", icon: "message-circle", button: true },
  { route: "add", icon: "plus", primary: true },
  { route: "receipts", icon: "receipt" },
  { route: "accounts", icon: "landmark" },
];

/**
 * BottomNav della web come tabBar: fissa in basso sopra il contenuto, h-16 + safe-area,
 * bg-background/80 con backdrop-blur, border-t, 5 colonne uguali. Voce: icona 20 (tratto 2.5
 * se attiva), text-xs medium (semibold e text-foreground se attiva), sottolineatura brand 2px.
 * "Aggiungi": cerchio brand 48 che sporge di 24, shadow-lg, ring-4 brand/40 se attivo.
 * Sulla chat resta nel flusso (la web apre un pannello a tutto schermo che la copre).
 * TODO(dep:expo-blur): BlurView 8px sotto il fondo bg-background/80; finché manca si usa
 * bg-background/95, lo stesso ripiego della web senza backdrop-filter.
 */
export function BottomNav({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    // Su Chrome Android la nav fissa resta sotto la tastiera: qui si nasconde.
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboard(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboard(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const current = state.routes[state.index]?.name;
  if (keyboard) return null;
  return (
    <View
      accessibilityRole="tablist"
      style={{
        position: current === "chat" ? "relative" : "absolute", left: 0, right: 0, bottom: 0, zIndex: tokens.zIndex.bottomNav,
        paddingBottom: insets.bottom, backgroundColor: alpha(t.background, 0.95), borderTopWidth: 1, borderTopColor: t.border,
      }}
    >
      <View style={{ height: 64, flexDirection: "row", alignItems: "center", maxWidth: 448, width: "100%", alignSelf: "center" }}>
        {ITEMS.map((item) => {
          const route = state.routes.find((r) => r.name === item.route);
          if (!route) return null;
          const active = !item.button && current === item.route;
          const label = descriptors[route.key]?.options.title ?? item.route;
          const color = active ? t.foreground : t.mutedForeground;
          const onPress = () => {
            const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
            if (current !== item.route && !event.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <View key={item.route} style={{ flex: 1, alignItems: "center" }}>
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={label}
                onPress={onPress}
                style={{ width: "100%", minWidth: 0, alignItems: "center", gap: 2, borderRadius: tokens.radius.lg, paddingHorizontal: 4, paddingVertical: 4 }}
              >
                {item.primary ? (
                  <View
                    style={{
                      marginTop: -24, width: 48, height: 48, borderRadius: 24, backgroundColor: t.brand,
                      alignItems: "center", justifyContent: "center",
                      boxShadow: active ? `0 0 0 4px ${alpha(t.brand, 0.4)}, ${tokens.shadow.lg}` : tokens.shadow.lg,
                    }}
                  >
                    <Icon name={item.icon} size={24} color={t.brandForeground} />
                  </View>
                ) : (
                  <Icon name={item.icon} size={20} color={color} strokeWidth={active ? 2.5 : 2} />
                )}
                <Txt
                  size="xs" weight={active ? "semibold" : "medium"} numberOfLines={1}
                  style={{ color, maxWidth: "100%", borderBottomWidth: 2, borderBottomColor: active && !item.primary ? t.brand : "transparent" }}
                >
                  {label}
                </Txt>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}
