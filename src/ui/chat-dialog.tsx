import { useEffect, useState, type ReactNode } from "react";
import { Modal, View, useWindowDimensions } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, ring } from "./components";
import { Overlay } from "./dialog";
import { DURATION, animateIn, animateOut, usePresence } from "./motion";
import { useTheme } from "./theme";
import { alpha } from "./tokens";

let isOpen = false;
const listeners = new Set<(open: boolean) => void>();
const set = (open: boolean) => { isOpen = open; listeners.forEach((l) => l(open)); };
/** "Chiedi" nella bottom nav: nella web è un DialogTrigger, non una rotta. */
export const openChat = () => set(true);
export const closeChat = () => set(false);

/**
 * DialogContent di ChatLauncher: a tutto schermo nel viewport (che nella TWA esclude le barre di
 * sistema), bg-popover, ring-1 foreground/10, senza raggi né padding, sopra header e bottom nav.
 * Ingresso slide-in-from-left + fade 100ms ease (zoom-in-100: nessuna scala), uscita speculare;
 * overlay bg-black/10 + blur 4px; X ghost 44 in alto a destra (showCloseButton).
 */
export function ChatDialog({ children }: { children: ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [open, setOpen] = useState(isOpen);
  useEffect(() => {
    listeners.add(setOpen);
    return () => void listeners.delete(setOpen);
  }, []);
  const { mounted, closing } = usePresence(open);
  const motion = { duration: DURATION.popup, x: -width };
  return (
    <Modal transparent visible={mounted} animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={closeChat}>
      <View style={{ flex: 1, marginTop: insets.top, marginBottom: insets.bottom }}>
        <Overlay closing={closing} />
        <Animated.View
          accessibilityViewIsModal
          style={[
            { flex: 1, backgroundColor: t.popover, overflow: "hidden", boxShadow: ring(alpha(t.foreground, 0.1)) },
            closing ? animateOut(motion) : animateIn(motion),
          ]}
        >
          {children}
          <Button
            variant="ghost" size="icon" icon="x" accessibilityLabel="Chiudi" onPress={closeChat}
            style={{ position: "absolute", top: 8, right: 8, width: 44, height: 44 }}
          />
        </Animated.View>
      </View>
    </Modal>
  );
}
