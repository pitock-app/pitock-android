import { useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated from "react-native-reanimated";
import { Txt, ring } from "./components";
import { Icon, type IconName } from "./icons";
import { POPUP_IN, POPUP_OUT, usePresence } from "./motion";
import { useTheme } from "./theme";
import { alpha, tokens } from "./tokens";

export type MenuItem = { label: string; icon?: IconName; onPress: () => void };

/**
 * Menu di base-ui come nella web (UserMenu): Menu.Positioner `side`/`align` con `sideOffset` 6,
 * Menu.Popup bg-popover, ring-1 foreground/10 + shadow-md, rounded-lg, p-1, min-w-52, ingresso e
 * uscita fade + zoom 95% in 100ms con origine sul lato dell'ancora. Nessun velo: il tocco fuori
 * chiude. GroupLabel px-2 py-1.5 text-xs medium muted; voce min-h-9 px-2 py-1.5 gap-2 text-sm,
 * icona 16 muted, evidenziata (pressed) con bg-accent.
 * `trigger` riceve `open` per lo stato `data-popup-open` (es. bg-accent sul trigger).
 */
export function Menu({
  trigger, label, items, side = "bottom", align = "end",
}: {
  trigger: (props: { open: boolean; onPress: () => void }) => ReactNode;
  label?: string;
  items: MenuItem[];
  side?: "bottom" | "top";
  align?: "start" | "end";
}) {
  const t = useTheme();
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const { width, height } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState({ x: 0, y: 0, w: 0, h: 0 });
  const { mounted, closing } = usePresence(open);
  const show = () => anchor.current?.measureInWindow((x, y, w, h) => { setRect({ x, y, w, h }); setOpen(true); });
  const close = () => setOpen(false);
  const pos = {
    ...(side === "bottom" ? { top: rect.y + rect.h + 6 } : { bottom: height - rect.y + 6 }),
    ...(align === "end" ? { right: width - rect.x - rect.w } : { left: rect.x }),
  };
  return (
    <>
      <View ref={anchor} collapsable={false} style={{ minWidth: 0, flexShrink: 1 }}>
        {trigger({ open, onPress: show })}
      </View>
      <Modal transparent visible={mounted} animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
        <Pressable accessibilityLabel="Chiudi menu" style={StyleSheet.absoluteFill} onPress={close} />
        <Animated.View
          accessibilityRole="menu"
          style={[
            {
              position: "absolute", ...pos, minWidth: 208, padding: 4, borderRadius: tokens.radius.lg, backgroundColor: t.popover,
              boxShadow: `${ring(alpha(t.foreground, 0.1))}, ${tokens.shadow.md}`,
              transformOrigin: `${align === "end" ? "right" : "left"} ${side === "bottom" ? "top" : "bottom"}`,
            },
            closing ? POPUP_OUT : POPUP_IN,
          ]}
        >
          {label ? (
            <Txt size="xs" weight="medium" tone="muted" style={{ paddingHorizontal: 8, paddingVertical: 6 }}>{label}</Txt>
          ) : null}
          {items.map((item) => (
            <Pressable
              key={item.label}
              accessibilityRole="menuitem"
              onPress={() => { close(); item.onPress(); }}
              style={({ pressed }) => ({
                minHeight: 36, flexDirection: "row", alignItems: "center", gap: 8, borderRadius: tokens.radius.md,
                paddingHorizontal: 8, paddingVertical: 6, backgroundColor: pressed ? t.accent : "transparent",
              })}
            >
              {({ pressed }) => (
                <>
                  {item.icon ? <Icon name={item.icon} size={16} color={t.mutedForeground} /> : null}
                  <Txt size="sm" style={{ color: pressed ? t.accentForeground : t.popoverForeground }}>{item.label}</Txt>
                </>
              )}
            </Pressable>
          ))}
        </Animated.View>
      </Modal>
    </>
  );
}
