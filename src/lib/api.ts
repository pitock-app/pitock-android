import { createApiClient } from "./client";
import { config } from "./config";
import type { components } from "./schema";
import { supabase } from "./supabase";

export type Schemas = components["schemas"];

export const api = createApiClient(config.apiUrl, {
  async getAccessToken() {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  },
  async refreshAccessToken() {
    const { data, error } = await supabase.auth.refreshSession();
    return error ? null : (data.session?.access_token ?? null);
  },
  async onSessionExpired() {
    // Senza rete la sessione resta salvata: si esce solo se Supabase la rifiuta davvero.
    const { error } = await supabase.auth.getUser();
    if (error && error.name !== "AuthRetryableFetchError")
      await supabase.auth.signOut({ scope: "local" });
  },
});
