import { createClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { AppState } from "react-native";
import { config, isConfigured } from "./config";

/** Link di ritorno della conferma email: va aggiunto ai Redirect URLs di Supabase. */
export const AUTH_CALLBACK_URL = "pitock://auth/callback";

// Senza configurazione l'app mostra una schermata di errore e non fa richieste.
export const supabase = createClient(
  isConfigured ? config.supabaseUrl : "https://non-configurato.invalid",
  isConfigured ? config.supabaseAnonKey : "non-configurato",
  {
    auth: {
      storage: {
        getItem: (key) => SecureStore.getItemAsync(key),
        setItem: (key, value) => SecureStore.setItemAsync(key, value),
        removeItem: (key) => SecureStore.deleteItemAsync(key),
      },
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      // Un'altra app che intercetta il link non può usare il codice senza il verifier salvato qui.
      flowType: "pkce",
    },
  },
);

// In background i timer si fermano: il rinnovo riparte quando l'app torna visibile.
if (isConfigured) {
  AppState.addEventListener("change", (state) => {
    if (state === "active") void supabase.auth.startAutoRefresh();
    else void supabase.auth.stopAutoRefresh();
  });
}
