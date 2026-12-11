import type { ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Backdrop, rootBlurTarget } from "./blur";
import { Button, Txt, ring } from "./components";
import { OVERLAY_IN, OVERLAY_OUT, POPUP_IN, POPUP_OUT, usePresence } from "./motion";
import { useTheme } from "./theme";
import { alpha, tokens } from "./tokens";

/**
 * Overlay dei popup della web: `bg-black/10` + `backdrop-blur-xs` (4px) sulla navigazione
 * (`rootBlurTarget`, montato nel layout radice), fade 100ms ease.
 */
export function Overlay({ closing, onPress }: { closing: boolean; onPress?: () => void }) {
  return (
    <Animated.View style={[StyleSheet.absoluteFill, closing ? OVERLAY_OUT : OVERLAY_IN]}>
      <Backdrop target={rootBlurTarget} blur={tokens.blur.xs} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: alpha(tokens.palette.black, 0.1) }]} />
      <Pressable accessibilityLabel="Chiudi" style={StyleSheet.absoluteFill} onPress={onPress} />
    </Animated.View>
  );
}

/**
 * Dialog e AlertDialog della web (base-ui): finestra centrata larga 100% - 2rem, bg-popover,
 * ring-1 foreground/10, rounded-xl, p-4, gap-4, ingresso e uscita fade + zoom 95% in 100ms.
 * `alert` (default, come gli usi attuali): intestazione centrata, nessuna X, il tocco fuori non
 * chiude. `dialog`: intestazione a sinistra e X ghost 44 in alto a destra.
 */
export function Dialog({
  open, onClose, title, description, children, variant = "alert",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  variant?: "alert" | "dialog";
}) {
  const t = useTheme();
  const { mounted, closing } = usePresence(open);
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const alert = variant === "alert";
  return (
    <Modal transparent visible={mounted} animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      {/* Il velo copre il viewport, non la barra di stato. */}
      <View style={{ position: "absolute", top: insets.top, left: 0, right: 0, bottom: 0 }}>
        <Overlay closing={closing} onPress={alert ? undefined : onClose} />
      </View>
      {/* Centrato nel viewport della web: tra barra di stato e barra di navigazione. */}
      <View
        pointerEvents="box-none"
        style={{ flex: 1, justifyContent: "center", paddingHorizontal: 16, paddingTop: insets.top, paddingBottom: insets.bottom }}
      >
        <Animated.View
          accessibilityViewIsModal
          style={[
            {
              maxHeight: height - 32 - insets.top - insets.bottom, backgroundColor: t.popover, borderRadius: tokens.radius.xl,
              overflow: "hidden", boxShadow: ring(alpha(t.foreground, 0.1)),
            },
            closing ? POPUP_OUT : POPUP_IN,
          ]}
        >
          <ScrollView overScrollMode="never" keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 16 }}>
            <View style={{ gap: alert ? 6 : 8, alignItems: alert ? "center" : "stretch" }}>
              <Txt
                weight="medium" accessibilityRole="header"
                style={{ color: t.popoverForeground, textAlign: alert ? "center" : "left", lineHeight: alert ? 24 : 16 }}
              >
                {title}
              </Txt>
              {description ? (
                <Txt
                  size="sm" tone="muted" style={{ textAlign: alert ? "center" : "left" }}
                  textBreakStrategy={alert ? "balanced" : "simple"} // text-balance dell'AlertDialog
                >
                  {description}
                </Txt>
              ) : null}
            </View>
            {children}
          </ScrollView>
          {alert ? null : (
            <Button
              variant="ghost" size="icon" icon="x" accessibilityLabel="Chiudi" onPress={onClose}
              style={{ position: "absolute", top: 8, right: 8, width: 44, height: 44 }}
            />
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

/** DialogFooter: bg-muted/50, border-t, p-4, -mx-4 -mb-4, colonna invertita con gap-2. */
export function DialogFooter({ children }: { children: ReactNode }) {
  const t = useTheme();
  return (
    <View
      style={{
        marginHorizontal: -16, marginBottom: -16, padding: 16, gap: 8, flexDirection: "column-reverse",
        backgroundColor: alpha(t.soft, 0.5), borderTopWidth: 1, borderTopColor: t.border,
      }}
    >
      {children}
    </View>
  );
}

/**
 * Annulla (outline) sotto, azione sopra, entrambi h-11 a tutta larghezza, come la web.
 * `cancelDisabled`: `AlertDialogCancel disabled` durante l'attesa (opacità .5), come DeleteAccountDialog.
 */
export function DialogActions({
  cancel = "Annulla", confirm, kind = "primary", busy, disabled, cancelDisabled, onCancel, onConfirm,
}: {
  cancel?: string; confirm: string; kind?: "primary" | "danger"; busy?: boolean; disabled?: boolean;
  cancelDisabled?: boolean; onCancel: () => void; onConfirm: () => void;
}) {
  return (
    <DialogFooter>
      <Button variant="outline" style={{ height: 44 }} disabled={cancelDisabled} onPress={onCancel}>{cancel}</Button>
      <Button
        variant={kind === "danger" ? "destructive" : "default"} style={{ height: 44 }}
        busy={busy} disabled={disabled} onPress={onConfirm}
      >
        {confirm}
      </Button>
    </DialogFooter>
  );
}
