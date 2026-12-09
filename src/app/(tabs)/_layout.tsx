import { Image } from "expo-image";
import { Tabs, useRouter } from "expo-router";
import { Pressable, Text, useColorScheme, View, type ColorValue } from "react-native";
import { Icon, type IconName } from "@/ui/icons";
import { Txt } from "@/ui/components";
import { useTheme } from "@/ui/theme";
import { useSession } from "@/lib/session";
import { useShareIntent } from "@/lib/share-intent";
import { supabase } from "@/lib/supabase";
import { readTheme, saveTheme } from "@/lib/preferences";
import { useState } from "react";

const tabIcon = (name: IconName) =>
  function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <Icon name={name} size={22} color={color} strokeWidth={focused ? 2.5 : 2} />;
  };

/** Logo e nome, come l'header del sito. */
function Brand() {
  const scheme = useColorScheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Image
        source={scheme === "dark" ? require("../../../assets/logo-light.png") : require("../../../assets/logo.png")}
        style={{ width: 28, height: 28 }}
        accessibilityIgnoresInvertColors
      />
      <Txt bold size={18}>Pitock</Txt>
    </View>
  );
}

/** Utente in alto a destra: apre le impostazioni, come il menu account del sito. */
function Account() {
  const t = useTheme();
  const router = useRouter();
  const { session } = useSession();
  const scheme = useColorScheme();
  const [, bump] = useState(0);
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Impostazioni e account"
        onPress={() => router.push("/settings-ai")}
        style={{ flexDirection: "row", alignItems: "center", gap: 6, padding: 8, maxWidth: 170 }}
      >
        <Icon name="user" size={18} color={t.text} />
        <Txt size={14} numberOfLines={1}>{session?.user.email ?? ""}</Txt>
      </Pressable>
      {/* Esce solo da questo telefono: le altre sessioni restano attive, anche senza rete. */}
      <Pressable
        accessibilityRole="button" accessibilityLabel="Esci" hitSlop={6}
        onPress={() => void supabase.auth.signOut({ scope: "local" })}
        style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center" }}
      >
        <Icon name="logout" size={18} color={t.text} />
      </Pressable>
      <Pressable
        accessibilityRole="button" accessibilityLabel="Cambia tema" hitSlop={6}
        onPress={() => {
          saveTheme((readTheme() === "system" ? scheme : readTheme()) === "dark" ? "light" : "dark");
          bump((n) => n + 1);
        }}
        style={{ width: 40, height: 44, alignItems: "center", justifyContent: "center", marginRight: 4 }}
      >
        <Icon name={scheme === "dark" ? "sun" : "moon"} size={18} color={t.text} />
      </Pressable>
    </View>
  );
}

export default function TabsLayout() {
  const t = useTheme();
  useShareIntent();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: t.bg, borderBottomWidth: 1, borderBottomColor: t.border },
        headerShadowVisible: false,
        headerTitle: () => <Brand />,
        headerTitleAlign: "left",
        headerRight: () => <Account />,
        tabBarStyle: { backgroundColor: t.bg, borderTopColor: t.border, height: 64 },
        tabBarActiveTintColor: t.text,
        tabBarInactiveTintColor: t.muted,
        tabBarHideOnKeyboard: true,
        // Etichetta sottolineata in ambra sulla voce attiva, come la bottom nav del sito.
        tabBarLabel: ({ focused, color, children }) => (
          <Text
            numberOfLines={1}
            style={{
              color, fontSize: 12, fontWeight: focused ? "600" : "500", borderBottomWidth: 2,
              borderBottomColor: focused ? t.brand : "transparent",
            }}
          >
            {children}
          </Text>
        ),
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Dashboard", tabBarIcon: tabIcon("dashboard") }} />
      <Tabs.Screen name="chat" options={{ title: "Chiedi", tabBarIcon: tabIcon("chat") }} />
      <Tabs.Screen
        name="add"
        options={{
          title: "Aggiungi",
          // Il pulsante centrale in evidenza: cerchio ambra che sporge dalla barra.
          tabBarIcon: ({ focused }) => (
            <View
              style={{
                width: 52, height: 52, borderRadius: 26, backgroundColor: t.brand, marginTop: -26,
                alignItems: "center", justifyContent: "center", elevation: 6,
                borderWidth: focused ? 4 : 0, borderColor: `${t.brand}66`,
              }}
            >
              <Icon name="plus" size={26} color={t.onBrand} />
            </View>
          ),
          tabBarLabel: ({ focused, color }) => (
            <Text style={{ color, fontSize: 12, fontWeight: focused ? "600" : "500" }}>
              Aggiungi
            </Text>
          ),
        }}
      />
      <Tabs.Screen name="receipts" options={{ title: "Scontrini", tabBarIcon: tabIcon("receipt") }} />
      <Tabs.Screen
        name="accounts"
        options={{ title: "Riconciliazione", tabBarIcon: tabIcon("landmark") }}
      />
      {/* Fuori dalla barra: si apre dall'utente in alto a destra. */}
      <Tabs.Screen name="settings" options={{ tabBarButton: () => null, tabBarItemStyle: { display: "none" }, title: "Impostazioni" }} />
      <Tabs.Screen name="settings-ai" options={{ tabBarButton: () => null, tabBarItemStyle: { display: "none" }, title: "Impostazioni" }} />
      <Tabs.Screen name="settings-usage" options={{ tabBarButton: () => null, tabBarItemStyle: { display: "none" }, title: "Impostazioni" }} />
      <Tabs.Screen name="settings-account" options={{ tabBarButton: () => null, tabBarItemStyle: { display: "none" }, title: "Impostazioni" }} />
    </Tabs>
  );
}
