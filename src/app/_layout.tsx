import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { StatusBar } from "expo-status-bar";
import { BlurTarget, rootBlurTarget } from "@/ui/blur";
import { Card, Loading, Screen, Txt } from "@/ui/components";
import { useTheme } from "@/ui/theme";
import { ToastHost } from "@/ui/toast";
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
      // La web cambia pagina senza animazioni e non ha header nativi.
      screenOptions={{ headerShown: false, animation: "none", contentStyle: { backgroundColor: t.background } }}
    >
      <Stack.Protected guard={session !== null}>
        <Stack.Screen name="(tabs)" />
      </Stack.Protected>
      <Stack.Protected guard={session === null}>
        <Stack.Screen name="login" />
        <Stack.Screen name="register" />
      </Stack.Protected>
      <Stack.Screen name="auth/callback" />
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
            {/* Bersaglio del blur dietro i popup (Modal): tutta la navigazione. */}
            <BlurTarget target={rootBlurTarget}>
              <Navigation />
            </BlurTarget>
            <ToastHost />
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
