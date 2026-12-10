import { Tabs, useRouter } from "expo-router";
import { Pressable, useColorScheme, useWindowDimensions, View } from "react-native";
import { Button, Txt } from "@/ui/components";
import { Icon } from "@/ui/icons";
import { AppHeader, BottomNav } from "@/ui/nav";
import { useTheme } from "@/ui/theme";
import { ToastHost } from "@/ui/toast";
import { useSession } from "@/lib/session";
import { useShareIntent } from "@/lib/share-intent";
import { supabase } from "@/lib/supabase";
import { readTheme, saveTheme } from "@/lib/preferences";
import { useState } from "react";

/**
 * UserMenu "compact" + ThemeToggle della web. Il trigger apre le impostazioni (il menu a tendina
 * della web è lavoro della schermata shell__usermenu).
 */
function Account() {
  const t = useTheme();
  const router = useRouter();
  const { session } = useSession();
  const scheme = useColorScheme();
  const [, bump] = useState(0);
  const { width } = useWindowDimensions();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, minWidth: 0 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Menu account: ${session?.user.email ?? ""}`}
          onPress={() => router.push("/settings-ai")}
          style={{ height: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8, minWidth: 0 }}
        >
          <Icon name="user-round" size={16} color={t.mutedForeground} />
          <Txt size="xs" numberOfLines={1} style={{ maxWidth: width * 0.4, flexShrink: 1 }}>{session?.user.email ?? ""}</Txt>
        </Pressable>
        {/* Esce solo da questo telefono: le altre sessioni restano attive, anche senza rete. */}
        <Button
          variant="ghost" size="icon" icon="log-out" accessibilityLabel="Esci" style={{ width: 44, height: 44 }}
          onPress={() => void supabase.auth.signOut({ scope: "local" })}
        />
      </View>
      <Button
        variant="ghost" size="icon" icon={scheme === "dark" ? "sun" : "moon"} accessibilityLabel="Cambia tema"
        style={{ width: 44, height: 44 }}
        onPress={() => {
          saveTheme((readTheme() === "system" ? scheme : readTheme()) === "dark" ? "light" : "dark");
          bump((n) => n + 1);
        }}
      />
    </View>
  );
}

const hidden = { href: null, title: "Impostazioni" } as const;

export default function TabsLayout() {
  const t = useTheme();
  useShareIntent();
  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <Tabs
        tabBar={(props) => <BottomNav {...props} />}
        screenOptions={{
          header: () => <AppHeader right={<Account />} />,
          // La web cambia pagina senza animazioni.
          animation: "none",
          sceneStyle: { backgroundColor: t.background },
        }}
      >
        <Tabs.Screen name="index" options={{ title: "Dashboard" }} />
        <Tabs.Screen name="chat" options={{ title: "Chiedi" }} />
        <Tabs.Screen name="add" options={{ title: "Aggiungi" }} />
        <Tabs.Screen name="receipts" options={{ title: "Scontrini" }} />
        <Tabs.Screen name="accounts" options={{ title: "Riconciliazione" }} />
        {/* Fuori dalla barra: si aprono dall'utente in alto a destra. */}
        <Tabs.Screen name="settings" options={hidden} />
        <Tabs.Screen name="settings-ai" options={hidden} />
        <Tabs.Screen name="settings-usage" options={hidden} />
        <Tabs.Screen name="settings-account" options={hidden} />
      </Tabs>
      <ToastHost />
    </View>
  );
}
