import { Tabs } from "expo-router";
import type { ColorValue } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useTheme } from "@/ui/theme";

const icon = (d: string) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path
          d={d} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    );
  };
const icons = {
  dashboard: icon("M4 20V10M10 20V4M16 20v-8M21 20H3"),
  receipts: icon("M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"),
  add: icon("M12 5v14M5 12h14"),
  accounts: icon("M3 10h18M5 10v8M10 10v8M14 10v8M19 10v8M3 21h18M12 3l9 5H3z"),
  chat: icon("M4 5h16v11H9l-5 4z"),
  settings: icon("M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4"),
};

export default function TabsLayout() {
  const t = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: t.card },
        headerTintColor: t.text,
        tabBarStyle: { backgroundColor: t.card, borderTopColor: t.border },
        tabBarActiveTintColor: t.primary,
        tabBarInactiveTintColor: t.muted,
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Dashboard", tabBarIcon: icons.dashboard }} />
      <Tabs.Screen name="receipts" options={{ title: "Scontrini", tabBarIcon: icons.receipts }} />
      <Tabs.Screen name="add" options={{ title: "Aggiungi", tabBarIcon: icons.add }} />
      <Tabs.Screen name="accounts" options={{ title: "Conti", tabBarIcon: icons.accounts }} />
      <Tabs.Screen name="chat" options={{ title: "Chat", tabBarIcon: icons.chat }} />
      <Tabs.Screen
        name="settings"
        options={{ title: "Impostazioni", tabBarIcon: icons.settings }}
      />
    </Tabs>
  );
}
