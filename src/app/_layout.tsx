import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { StatusBar } from "expo-status-bar";
import { Card, Loading, Screen, Txt } from "@/ui/components";
import { useTheme } from "@/ui/theme";
import { isConfigured } from "@/lib/config";
import { applyTheme, readTheme } from "@/lib/preferences";
import { queryClient, SessionProvider, useSession } from "@/lib/session";

applyTheme(readTheme());

function Navigation() {
  const { session, ready } = useSession();
  const t = useTheme();
  if (!ready) return <Screen top><Loading /></Screen>;
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: t.bg },
        headerShadowVisible: false,
        headerTintColor: t.text,
        contentStyle: { backgroundColor: t.bg },
      }}
    >
      <Stack.Protected guard={session !== null}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: "Indietro" }} />
        <Stack.Screen name="receipt/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="receipt/edit" options={{ headerShown: false }} />
        <Stack.Screen name="receipt/manual" options={{ headerShown: false }} />


      </Stack.Protected>
      <Stack.Protected guard={session === null}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="register" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="auto" />
      {isConfigured ? (
        <QueryClientProvider client={queryClient}>
          <SessionProvider>
            <Navigation />
          </SessionProvider>
        </QueryClientProvider>
      ) : (
        <Screen top>
          <Card title="App non configurata">
            <Txt>
              Compila .env.local con URL dell'API e di Supabase in HTTPS e con la chiave anon, poi
              ricrea l'APK.
            </Txt>
          </Card>
        </Screen>
      )}
    </GestureHandlerRootView>
  );
}
