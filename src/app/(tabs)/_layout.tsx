import { Tabs, useRouter } from "expo-router";
import { Fragment, useState } from "react";
import { Pressable, useColorScheme, useWindowDimensions, View } from "react-native";
import { BlurTarget, sceneBlurTarget } from "@/ui/blur";
import { ChatDialog } from "@/ui/chat-dialog";
import { ChatPanel } from "@/ui/chat-panel";
import { Button, ShellContext, Skeleton, Txt } from "@/ui/components";
import { Icon } from "@/ui/icons";
import { Menu } from "@/ui/menu";
import { AppHeader, BottomNav, useSceneGeneration } from "@/ui/nav";
import { useTheme } from "@/ui/theme";
import { tokens } from "@/ui/tokens";
import { useMe } from "@/lib/me";
import { useSession } from "@/lib/session";
import { useShareIntent } from "@/lib/share-intent";
import { supabase } from "@/lib/supabase";
import { readTheme, saveTheme } from "@/lib/preferences";

/** UserMenu "compact" della web: email che apre il menu delle impostazioni, poi Esci. */
function UserMenu() {
  const t = useTheme();
  const router = useRouter();
  const { session } = useSession();
  const { width } = useWindowDimensions();
  const me = useMe();
  const [leaving, setLeaving] = useState(false);
  // Se /v1/me fallisce o non ha l'email, ripiega sull'email della sessione.
  const email = me.data?.email ?? (me.isError || me.data ? session?.user.email : undefined);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0, flexShrink: 1 }}>
      {email ? <Menu
        label="Impostazioni"
        items={[
          { label: "Provider AI", icon: "sparkles", onPress: () => router.push("/settings-ai") },
          { label: "Consumo token", icon: "chart-column", onPress: () => router.push("/settings-usage") },
          { label: "Account", icon: "user-round", onPress: () => router.push("/settings-account") },
        ]}
        trigger={({ open, onPress }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Menu account: ${email}`}
            accessibilityState={{ expanded: open }}
            onPress={onPress}
            style={{
              height: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8, paddingVertical: 6,
              borderRadius: tokens.radius.md, minWidth: 0, backgroundColor: open ? t.accent : "transparent",
            }}
          >
            <Icon name="user-round" size={16} color={t.mutedForeground} />
            <Txt size="xs" numberOfLines={1} style={{ maxWidth: width * 0.4, flexShrink: 1, color: open ? t.accentForeground : t.foreground }}>
              {email}
            </Txt>
          </Pressable>
        )}
      /> : me.isError ? (
        <Button
          variant="ghost" size="sm" accessibilityLabel="Riprova a caricare l'email" style={{ height: 44 }}
          onPress={() => void me.refetch()}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Icon name="rotate-cw" size={14} color={t.destructive} />
            <Txt size={12.8} weight="medium" style={{ color: t.destructive }}>Riprova</Txt>
          </View>
        </Button>
      ) : (
        <View accessibilityRole="progressbar" accessibilityLabel="Caricamento…"><Skeleton width={Math.min(width * 0.3, 128)} height={16} /></View>
      )}
      {/* Esce solo da questo telefono: le altre sessioni restano attive, anche senza rete. */}
      <Button
        variant="ghost" size="icon" icon="log-out" accessibilityLabel="Esci" style={{ width: 44, height: 44 }}
        disabled={leaving}
        onPress={() => {
          setLeaving(true);
          void supabase.auth.signOut({ scope: "local" }).then(
            () => router.replace("/login"),
            () => setLeaving(false),
          );
        }}
      />
    </View>
  );
}

/** ThemeToggle della web: ghost size-11, sole in scuro, luna in chiaro. */
function ThemeToggle() {
  const scheme = useColorScheme();
  const [, bump] = useState(0);
  return (
    <Button
      variant="ghost" size="icon" icon={scheme === "dark" ? "sun" : "moon"} accessibilityLabel="Cambia tema"
      style={{ width: 44, height: 44 }}
      onPress={() => {
        saveTheme((readTheme() === "system" ? scheme : readTheme()) === "dark" ? "light" : "dark");
        bump((n) => n + 1);
      }}
    />
  );
}

// Fuori dalla barra: dettaglio e form scontrino (dentro la shell come nella web) e impostazioni.
const hidden = { href: null } as const;

/**
 * La shell della web (AppShell): header sticky, bottom nav fissa, chat in dialog, cambio pagina
 * senza animazioni. Ogni scena è un bersaglio di blur per header e nav.
 */
export default function TabsLayout() {
  const t = useTheme();
  const generation = useSceneGeneration();
  useShareIntent();
  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <Tabs
        backBehavior="history"
        tabBar={(props) => <BottomNav {...props} />}
        screenLayout={({ route, children }) => (
          <ShellContext.Provider value>
            <BlurTarget target={sceneBlurTarget(route.key)}>
              {/* Si rimonta (scroll in cima) a ogni tocco sulla nav e, per il dettaglio, a parametri nuovi. */}
              <Fragment key={`${generation(route.key)}:${route.name.startsWith("receipt/") ? JSON.stringify(route.params ?? {}) : ""}`}>
                {children}
              </Fragment>
            </BlurTarget>
          </ShellContext.Provider>
        )}
        screenOptions={{
          header: ({ route, navigation }) => (
            <AppHeader
              routeKey={route.key}
              navigation={navigation}
              right={<><UserMenu /><ThemeToggle /></>}
            />
          ),
          headerTransparent: true,
          animation: "none",
          sceneStyle: { backgroundColor: t.background },
        }}
      >
        <Tabs.Screen name="index" options={{ title: "Dashboard" }} />
        <Tabs.Screen name="add" options={{ title: "Aggiungi" }} />
        <Tabs.Screen name="receipts" options={{ title: "Scontrini" }} />
        <Tabs.Screen name="accounts" options={{ title: "Riconciliazione" }} />
        <Tabs.Screen name="receipt/[id]" options={hidden} />
        <Tabs.Screen name="receipt/edit" options={hidden} />
        <Tabs.Screen name="receipt/manual" options={hidden} />
        <Tabs.Screen name="settings" options={hidden} />
        <Tabs.Screen name="settings-ai" options={hidden} />
        <Tabs.Screen name="settings-usage" options={hidden} />
        <Tabs.Screen name="settings-account" options={hidden} />
      </Tabs>
      <ChatDialog>
        <ChatPanel />
      </ChatDialog>
    </View>
  );
}
