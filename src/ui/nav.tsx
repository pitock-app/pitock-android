import type { Tabs } from "expo-router";
import { useEffect, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { Keyboard, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Backdrop, sceneBlurTarget } from "./blur";
import { openChat } from "./chat-dialog";
import { HEADER_HEIGHT, Logo, Txt, scrollToTop } from "./components";
import { Icon, type IconName } from "./icons";
import { useTheme } from "./theme";
import { alpha, tokens } from "./tokens";

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];

/**
 * Header mobile di AppShell: sticky, h-14, bg-background/95 + backdrop-blur 8px, border-b,
 * px max(1rem, safe-area), logo 28 a sinistra, `right` (account e tema, gap-1) a destra.
 * Sta sopra la scena (header trasparente): il contenuto ci scorre sotto, sfocato, come la pagina
 * sotto l'header sticky. L'area della barra di stato è piena col theme-color, come nella TWA.
 */
export function AppHeader({ routeKey, navigation, right }: { routeKey: string; navigation: TabNavigation; right?: ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ zIndex: tokens.zIndex.header }}>
      <View style={{ height: insets.top, backgroundColor: t.background }} />
      <View
        style={{
          height: HEADER_HEIGHT, flexDirection: "row", alignItems: "center", justifyContent: "space-between",
          paddingLeft: Math.max(16, insets.left), paddingRight: Math.max(16, insets.right),
          borderBottomWidth: 1, borderBottomColor: t.border, overflow: "hidden",
        }}
      >
        <Backdrop target={sceneBlurTarget(routeKey)} blur={tokens.blur.DEFAULT} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: alpha(t.background, 0.95) }]} />
        {/* Link a /dashboard: nessun feedback al tocco, come il link della web. */}
        {/* paddingBottom 7: sulla web <a> è un blocco con un inline-flex sulla linea di base; lo strut
            (text-base, leading 24) aggiunge 7px sotto il logo, quindi il box è 35 e il logo sta a top 10, non 13.5. */}
        <Pressable accessibilityRole="link" accessibilityLabel="Dashboard" onPress={() => goHome(navigation)} style={{ paddingBottom: 7 }}>
          <Logo size={28} />
        </Pressable>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, minWidth: 0, flexShrink: 1 }}>{right}</View>
      </View>
    </View>
  );
}

// Ogni tocco su una voce della nav è una navigazione nuova nella web: la pagina riparte
// dall'alto. Il contatore entra nella key della scena (screenLayout); "indietro" non lo tocca.
const generations = new Map<string, number>();
const genListeners = new Set<() => void>();
let genVersion = 0;
function restart(routeKey: string) {
  generations.set(routeKey, (generations.get(routeKey) ?? 0) + 1);
  genVersion++;
  genListeners.forEach((l) => l());
}
type TabNavigation = {
  getState: () => { index: number; routes: { key: string; name: string }[] };
  navigate: (name: string) => void;
};
/** Logo dell'header (link a /dashboard): Dashboard da capo, o in cima se è già aperta. */
export function goHome(navigation: TabNavigation) {
  const state = navigation.getState();
  const home = state.routes.find((r) => r.name === "index");
  if (!home) return;
  if (state.routes[state.index]?.key === home.key) return scrollToTop(home.key);
  restart(home.key);
  navigation.navigate("index");
}

/** Key della scena: cambia a ogni tocco sulla sua voce della nav. */
export function useSceneGeneration() {
  useSyncExternalStore((l) => { genListeners.add(l); return () => void genListeners.delete(l); }, () => genVersion);
  return (routeKey: string) => generations.get(routeKey) ?? 0;
}

type NavItem = { key: string; title: string; icon: IconName; primary?: boolean; /** Rotte che la rendono attiva (isNavItemActive). */ routes: string[] };
/** navItems della web, con "Chiedi" (ChatLauncher) dopo Dashboard. */
const ITEMS: NavItem[] = [
  { key: "index", title: "Dashboard", icon: "layout-dashboard", routes: ["index"] },
  { key: "chat", title: "Chiedi", icon: "message-circle", routes: [] },
  { key: "add", title: "Aggiungi", icon: "plus", primary: true, routes: ["add", "receipt/manual"] },
  { key: "receipts", title: "Scontrini", icon: "receipt", routes: ["receipts", "receipt/[id]", "receipt/edit"] },
  { key: "accounts", title: "Riconciliazione", icon: "landmark", routes: ["accounts"] },
];

/**
 * BottomNav della web come tabBar: fissa in basso sopra il contenuto, h-16 + safe-area,
 * bg-background/80 + backdrop-blur 8px, border-t, 5 colonne uguali (max-w-md). Voce: icona 20
 * (tratto 2.5 se attiva), text-xs medium (semibold e text-foreground se attiva), sottolineatura
 * brand 2px. "Aggiungi": cerchio brand 48 che sporge di 24, shadow-lg, ring-4 brand/40 se attivo.
 * "Chiedi" apre ChatDialog (nella web è un DialogTrigger, mai attivo).
 */
export function BottomNav({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    // Su Chrome Android la nav fissa resta sotto la tastiera: qui si nasconde.
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboard(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboard(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const focused = state.routes[state.index];
  if (keyboard || !focused) return null;
  return (
    <View
      accessibilityRole="tablist"
      style={{
        position: "absolute", left: 0, right: 0, bottom: 0, zIndex: tokens.zIndex.bottomNav,
        paddingBottom: insets.bottom, borderTopWidth: 1, borderTopColor: t.border,
      }}
    >
      {/* Il blur è ritagliato qui: il cerchio "Aggiungi" deve sporgere sopra la barra. */}
      <View style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
        <Backdrop key={focused.key} target={sceneBlurTarget(focused.key)} blur={tokens.blur.DEFAULT} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: alpha(t.background, 0.8) }]} />
      </View>
      <View style={{ height: 64, flexDirection: "row", alignItems: "center", maxWidth: 448, width: "100%", alignSelf: "center" }}>
        {ITEMS.map((item) => {
          const active = item.routes.includes(focused.name);
          const color = active ? t.foreground : t.mutedForeground;
          const onPress = () => {
            if (item.key === "chat") return openChat();
            const route = state.routes.find((r) => r.name === item.key);
            if (!route) return;
            const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
            if (event.defaultPrevented) return;
            // Voce attiva: lo scroll torna in cima (listener tabPress in Screen); altrimenti pagina nuova.
            if (focused.key === route.key) return;
            restart(route.key);
            navigateToTab(route.key);
          };
          return (
            <View key={item.key} style={{ flex: 1, alignItems: "center" }}>
              <Pressable
                accessibilityRole={item.key === "chat" ? "button" : "tab"}
                accessibilityState={{ selected: active }}
                accessibilityLabel={item.key === "chat" ? "Apri l'assistente" : item.title}
                onPress={onPress}
                style={{ width: "100%", minWidth: 0, alignItems: "center", gap: 2, borderRadius: tokens.radius.lg, paddingHorizontal: 4, paddingVertical: 4 }}
              >
                {item.primary ? (
                  <View
                    style={{
                      marginTop: -24, width: 48, height: 48, borderRadius: tokens.radius.full, backgroundColor: t.brand,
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
                  {item.title}
                </Txt>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}
