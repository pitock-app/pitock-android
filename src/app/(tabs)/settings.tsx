import { useQuery } from "@tanstack/react-query";
import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Button, Card, Choice, ErrorCard, Line, PageHeader, Screen, Txt } from "@/ui/components";
import { api } from "@/lib/api";
import { unwrap } from "@/lib/client";
import { readTheme, saveTheme, type ThemePreference } from "@/lib/preferences";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";

const THEMES: readonly ThemePreference[] = ["system", "light", "dark"];

export default function Settings() {
  const router = useRouter();
  const { session } = useSession();
  const [theme, setTheme] = useState(readTheme);
  const me = useQuery({ queryKey: ["me"], queryFn: () => unwrap(api.GET("/v1/me")) });
  return (
    <Screen onRefresh={() => me.refetch()}>
      <PageHeader title="Impostazioni" description="Provider AI, consumo e account." />
      <Card title="Il tuo account">
        <Txt>{me.data?.email ?? session?.user.email ?? ""}</Txt>
        {me.data ? (
          <Txt tone="muted">
            Quota AI inclusa: {me.data.platformQuota.used} di {me.data.platformQuota.limit}
          </Txt>
        ) : null}
      </Card>
      {me.isError ? <ErrorCard error={me.error} retry={me.refetch} /> : null}
      <Card>
        <Line
          title="Provider AI" detail="Modello e chiavi personali"
          onPress={() => router.push("/settings/ai")}
        />
        <Line
          title="Consumo AI" detail="Token, costi e chiamate"
          onPress={() => router.push("/settings/usage")}
        />
        <Line
          title="Account" detail="Eliminazione dell'account e dei dati"
          onPress={() => router.push("/settings/account")}
        />
      </Card>
      <Card title="Aspetto">
        <Choice
          label="Tema" options={THEMES} value={theme}
          labels={{ system: "Sistema", light: "Chiaro", dark: "Scuro" }}
          onChange={(next) => {
            if (!next) return;
            setTheme(next);
            saveTheme(next);
          }}
        />
      </Card>
      {/* Uscita solo da questo telefono: le altre sessioni restano attive, anche senza rete. */}
      <Button
        kind="secondary"
        title="Esci"
        onPress={() => void supabase.auth.signOut({ scope: "local" })}
      />
      <Txt size={13} tone="muted">Versione {Constants.expoConfig?.version ?? ""}</Txt>
    </Screen>
  );
}
