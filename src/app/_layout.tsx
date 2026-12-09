import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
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
        <Stack.Screen name="receipt/[id]" options={{ title: "Scontrino" }} />
        <Stack.Screen name="receipt/edit" options={{ title: "Correggi" }} />
        <Stack.Screen name="receipt/manual" options={{ title: "Inserimento manuale" }} />
        <Stack.Screen name="settings/ai" options={{ title: "Provider AI" }} />
        <Stack.Screen name="settings/usage" options={{ title: "Consumo AI" }} />
        <Stack.Screen name="settings/account" options={{ title: "Account" }} />
      </Stack.Protected>
      <Stack.Protected guard={session === null}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
        <Stack.Screen name="register" options={{ title: "Registrati" }} />
      </Stack.Protected>
      <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <>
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
    </>
  );
}
