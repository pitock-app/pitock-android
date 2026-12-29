import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Txt } from "./components";
import { Icon } from "./icons";
import { useTheme } from "./theme";

/**
 * Sezione ripiegabile: il titolo è un pulsante (stato `expanded`), il contenuto resta montato
 * ma nascosto, così i campi del form non perdono i valori. Con `open` + `onOpenChange` si
 * controlla da fuori (es. per aprirla davanti a un errore di validazione).
 */
export function Disclosure({
  title, badge, open: controlled, onOpenChange, defaultOpen = false, children,
}: {
  title: string;
  badge?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const t = useTheme();
  const [inner, setInner] = useState(defaultOpen);
  const open = controlled ?? inner;
  const toggle = () => {
    setInner(!open);
    onOpenChange?.(!open);
  };
  return (
    <View style={{ gap: 12 }}>
      <Pressable
        accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded: open }}
        onPress={toggle}
        style={{ minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}
      >
        <Txt size="xl" weight="bold" accessibilityRole="header">{title}</Txt>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {badge ? <Txt tone="muted">{badge}</Txt> : null}
          <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}>
            <Icon name="chevron-down" size={20} color={t.muted} />
          </View>
        </View>
      </Pressable>
      <View style={open ? { gap: 12 } : { display: "none" }}>{children}</View>
    </View>
  );
}
