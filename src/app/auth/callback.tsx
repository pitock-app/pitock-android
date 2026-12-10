import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";

/** Apertura da pitock://auth/callback?code=… dopo la conferma dell'email. Come la web: nessuna UI, fallimento → /login. */
export default function AuthCallback() {
  const router = useRouter();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const used = useRef(false); // il codice vale una volta sola

  useEffect(() => {
    if (used.current) return;
    used.current = true;
    void (async () => {
      const ok =
        typeof code === "string" && !(await supabase.auth.exchangeCodeForSession(code)).error;
      router.replace(ok ? "/" : "/login");
    })();
  }, [code, router]);

  return null;
}
