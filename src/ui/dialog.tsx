import type { ReactNode } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { Button, Txt } from "./components";
import { RADIUS, useTheme } from "./theme";

/** Finestra centrata come i dialog del sito. */
export function Dialog({
  open, onClose, title, description, children,
}: { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <Modal transparent visible={open} animationType="fade" onRequestClose={onClose}>
      <Pressable
        accessibilityLabel="Chiudi" onPress={onClose}
        style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 16 }}
      >
        <Pressable
          onPress={() => {}}
          style={{ maxHeight: "90%", backgroundColor: t.card, borderRadius: RADIUS.card, borderWidth: 1, borderColor: t.border }}
        >
          <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
            <View style={{ gap: 6 }}>
              <Txt bold size={18} accessibilityRole="header">{title}</Txt>
              {description ? <Txt tone="muted" size={14}>{description}</Txt> : null}
            </View>
            {children}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function DialogActions({
  cancel = "Annulla", confirm, kind = "primary", busy, disabled, onCancel, onConfirm,
}: {
  cancel?: string; confirm: string; kind?: "primary" | "danger"; busy?: boolean; disabled?: boolean;
  onCancel: () => void; onConfirm: () => void;
}) {
  return (
    <View style={{ gap: 8 }}>
      <Button kind={kind} title={confirm} busy={busy} disabled={disabled} onPress={onConfirm} />
      <Button kind="secondary" title={cancel} onPress={onCancel} />
    </View>
  );
}
