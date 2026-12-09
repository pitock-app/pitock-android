import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "./theme";

let current: string | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<(message: string | null) => void>();

/** Avviso breve in basso, come i toast del sito. Serve un <ToastHost/> sulla schermata. */
export function toast(message: string) {
  current = message;
  listeners.forEach((l) => l(current));
  clearTimeout(timer);
  timer = setTimeout(() => {
    current = null;
    listeners.forEach((l) => l(null));
  }, 3500);
}

export function ToastHost() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [message, setMessage] = useState(current);
  useEffect(() => {
    listeners.add(setMessage);
    return () => void listeners.delete(setMessage);
  }, []);
  if (!message) return null;
  return (
    <View
      pointerEvents="none" accessibilityLiveRegion="polite"
      style={{ position: "absolute", left: 16, right: 16, bottom: insets.bottom + 16, alignItems: "center" }}
    >
      <View style={{ backgroundColor: t.text, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 12 }}>
        <Text style={{ color: t.bg, fontSize: 14 }}>{message}</Text>
      </View>
    </View>
  );
}
