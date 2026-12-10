import { Redirect, useLocalSearchParams } from "expo-router";

/** Come la web: /receipts/[id]?edit=1 è il dettaglio con il focus sull'Esercente. */
export default function Edit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={{ pathname: "/receipt/[id]", params: { id, edit: "1" } }} />;
}
