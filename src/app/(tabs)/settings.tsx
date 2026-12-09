import { Redirect } from "expo-router";

/** Come il sito: /settings apre la prima scheda. */
export default function Settings() {
  return <Redirect href="/settings-ai" />;
}
