import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Button, Card, Loading, Screen, Txt } from "@/ui/components";
import { supabase } from "@/lib/supabase";

/** Apertura da pitock://auth/callback?code=… dopo la conferma dell'email. */
export default function AuthCallback() {
  const router = useRouter();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const used = useRef(false); // il codice vale una volta sola
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (used.current) return;
    used.current = true;
    void (async () => {
      const ok =
        typeof code === "string" && !(await supabase.auth.exchangeCodeForSession(code)).error;
      if (ok) router.replace("/");
      else setFailed(true);
    })();
  }, [code, router]);

  return (
    <Screen top>
      {failed ? (
        <Card title="Accesso non completato">
          <Txt>
            Il link è scaduto, già usato o aperto su un altro telefono. Se l'email è confermata,
            accedi con la password.
          </Txt>
          <Button title="Continua" onPress={() => router.replace("/")} />
        </Card>
      ) : (
        <Loading label="Accesso in corso…" />
      )}
    </Screen>
  );
}
