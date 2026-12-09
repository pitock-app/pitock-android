import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { PageHeader, Screen, Txt } from "./components";
import { useTheme } from "./theme";

const TABS = [
  { id: "ai", label: "Provider AI", href: "/settings-ai" },
  { id: "usage", label: "Consumo token", href: "/settings-usage" },
  { id: "account", label: "Account", href: "/settings-account" },
] as const;

/** Intestazione e schede delle impostazioni, come la pagina del sito. */
export function SettingsShell({
  active, children, onRefresh,
}: { active: (typeof TABS)[number]["id"]; children: ReactNode; onRefresh?: () => Promise<unknown> }) {
  const t = useTheme();
  const router = useRouter();
  return (
    <Screen onRefresh={onRefresh}>
      <PageHeader title="Impostazioni" description="Provider AI, consumo e account." />
      <View style={{ borderBottomWidth: 1, borderBottomColor: t.border }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist">
          {TABS.map((tab) => {
            const on = tab.id === active;
            return (
              <Pressable
                key={tab.id} accessibilityRole="tab" accessibilityState={{ selected: on }}
                onPress={() => !on && router.replace(tab.href)}
                style={{
                  minHeight: 48, paddingHorizontal: 14, justifyContent: "center",
                  backgroundColor: on ? t.soft : "transparent", borderBottomWidth: 2,
                  borderBottomColor: on ? t.brand : "transparent", borderTopLeftRadius: 8, borderTopRightRadius: 8,
                }}
              >
                <Txt tone={on ? "text" : "muted"} style={{ fontWeight: on ? "600" : "400" }}>{tab.label}</Txt>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      {children}
    </Screen>
  );
}
