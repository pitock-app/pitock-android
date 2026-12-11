import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { PageHeader, Screen, Txt } from "./components";
import { useTheme } from "./theme";
import { tokens } from "./tokens";

const TABS = [
  { id: "ai", label: "Provider AI", href: "/settings-ai" },
  { id: "usage", label: "Consumo token", href: "/settings-usage" },
  { id: "account", label: "Account", href: "/settings-account" },
] as const;

/** SettingsLayout della web: PageHeader, SettingsNav (tab con border-b) e h2 della pagina (text-lg semibold mb-4). */
export function SettingsShell({
  active, children, onRefresh,
}: { active: (typeof TABS)[number]["id"]; children: ReactNode; onRefresh?: () => Promise<unknown> }) {
  const t = useTheme();
  const router = useRouter();
  return (
    <Screen onRefresh={onRefresh} footer={active === "account"}>
      <PageHeader title="Impostazioni" description="Provider AI, consumo e account." />
      <View accessibilityRole="tablist" style={{ borderBottomWidth: 1, borderBottomColor: t.border }}>
        <ScrollView horizontal overScrollMode="never" showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 4, gap: 4 }}>
          {TABS.map((tab) => {
            const on = tab.id === active;
            return (
              <Pressable
                key={tab.id} accessibilityRole="tab" accessibilityState={{ selected: on }}
                onPress={() => !on && router.replace(tab.href)}
                style={{
                  minHeight: 44, paddingHorizontal: 12, paddingVertical: 8, justifyContent: "center",
                  borderRadius: tokens.radius.md, backgroundColor: on ? t.accent : "transparent",
                  ...(on ? { borderBottomLeftRadius: 0, borderBottomRightRadius: 0, borderBottomWidth: 2, borderBottomColor: t.brand } : null),
                }}
              >
                <Txt size="sm" weight={on ? "semibold" : "medium"} numberOfLines={1} style={{ color: on ? t.accentForeground : t.mutedForeground }}>
                  {tab.label}
                </Txt>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <View>
        <Txt size="lg" weight="semibold" accessibilityRole="header" style={{ marginBottom: 16 }}>
          {TABS.find((x) => x.id === active)!.label}
        </Txt>
        {children}
      </View>
    </Screen>
  );
}
