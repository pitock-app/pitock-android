import { Redirect } from "expo-router";

/** Come la web: l'inserimento manuale sta nel tab Manuale di /add. */
export default function Manual() {
  return <Redirect href={{ pathname: "/add", params: { tab: "manual" } }} />;
}
