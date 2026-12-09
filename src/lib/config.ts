// Expo sostituisce process.env.EXPO_PUBLIC_* in build: i nomi vanno scritti per esteso.
export const config = {
  apiUrl: (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/+$/, ""),
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? "",
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "",
};

/** Tutti e tre i valori presenti e URL in HTTPS: il token non deve viaggiare in chiaro. */
export const isConfigured =
  /^https:\/\//.test(config.apiUrl) &&
  /^https:\/\//.test(config.supabaseUrl) &&
  config.supabaseAnonKey !== "";
