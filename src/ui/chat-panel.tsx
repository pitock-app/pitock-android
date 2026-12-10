import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, ErrorText, Txt } from "@/ui/components";
import { Icon } from "@/ui/icons";
import { useTheme } from "@/ui/theme";
import { Bars, LineChart, Pie } from "@/ui/charts";
import type { Schemas } from "@/lib/api";
import { MAX_CHARS, useChat } from "@/lib/chat-store";

const EXAMPLES = [
  "Quanto ho speso di carne questo mese?",
  "Come si dividono le mie spese per categoria quest'anno?",
  "Quanto ho speso al mese negli ultimi 6 mesi?",
  "Dove faccio la spesa più spesso?",
];

function Chart({ chart }: { chart: Schemas["ChatChart"] }) {
  const points = chart.points.map((p, i) => ({ key: String(i), label: p.label, value: p.value }));
  return (
    <>
      <Txt bold>{chart.title}</Txt>
      {chart.type === "pie" ? (
        <Pie points={points} />
      ) : (
        <>
          {chart.type === "line" && points.length ? (
            <LineChart label={chart.title} values={points.map((p) => p.value)} labels={points.map((p) => p.label)} />
          ) : null}
          <Bars points={points} />
        </>
      )}
    </>
  );
}

/** Contenuto del pannello chat (ChatPanel della web), mostrato dentro ChatDialog. */
export function ChatPanel() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { messages, busy, error } = useChat();
  const [text, setText] = useState("");
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const send = () => {
    if (!text.trim() || busy) return;
    useChat.ask(text);
    setText("");
  };
  const disabled = busy || !text.trim();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8, padding: 16, borderBottomWidth: 1, borderBottomColor: t.border }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt bold size={18}>Chiedi a Pitock</Txt>
          <Txt tone="muted" size={14}>Domande sulle tue spese. I numeri vengono dai tuoi scontrini.</Txt>
        </View>
        {messages.length ? (
          <Pressable
            accessibilityRole="button" accessibilityLabel="Cancella la conversazione"
            onPress={useChat.clear} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
          >
            <Icon name="trash" size={20} color={t.text} />
          </Pressable>
        ) : null}
      </View>
      <ScrollView
        ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 12 }}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
        keyboardShouldPersistTaps="handled"
      >
        {messages.length === 0 ? (
          <View style={{ gap: 12 }}>
            <Txt tone="muted" size={14}>Prova a chiedere:</Txt>
            {EXAMPLES.map((q) => (
              <Pressable
                key={q} accessibilityRole="button" onPress={() => useChat.ask(q)}
                style={{ borderWidth: 1, borderColor: t.border, borderRadius: 8, minHeight: 44, paddingHorizontal: 14, paddingVertical: 10, justifyContent: "center" }}
              >
                <Txt>{q}</Txt>
              </Pressable>
            ))}
          </View>
        ) : null}
        {messages.map((m, i) =>
          m.role === "user" ? (
            <View key={i} style={{ alignSelf: "flex-end", maxWidth: "85%", backgroundColor: t.brand, borderRadius: 16, borderBottomRightRadius: 4, paddingHorizontal: 12, paddingVertical: 8 }}>
              <Text style={{ color: t.onBrand, fontSize: 14 }} selectable>{m.content}</Text>
            </View>
          ) : (
            <View key={i} style={{ alignSelf: "flex-start", maxWidth: "100%", gap: 8 }}>
              <View style={{ backgroundColor: t.muted + "22", borderRadius: 16, borderBottomLeftRadius: 4, paddingHorizontal: 12, paddingVertical: 8 }}>
                <Txt size={14} selectable>{m.content}</Txt>
              </View>
              {m.grounded === false ? (
                <Txt size={12} tone="muted">Risposta senza numeri: non è stato possibile verificarli sui dati.</Txt>
              ) : null}
              {m.charts?.map((chart, c) => <Chart key={c} chart={chart} />)}
            </View>
          ),
        )}
        {busy ? <Txt tone="muted" size={14}>Sto controllando i tuoi scontrini…</Txt> : null}
        {error ? (
          <View style={{ gap: 8, alignItems: "flex-start" }}>
            <ErrorText error={error} />
            <Button kind="secondary" title="Riprova" onPress={useChat.retry} />
          </View>
        ) : null}
      </ScrollView>
      {/* pb-[max(0.75rem,env(safe-area-inset-bottom))] del form della web */}
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, padding: 12, paddingBottom: Math.max(12, insets.bottom), borderTopWidth: 1, borderTopColor: t.border }}>
        <TextInput
          value={text} onChangeText={setText} maxLength={MAX_CHARS} multiline
          placeholder="Scrivi una domanda…" placeholderTextColor={t.muted}
          accessibilityLabel="La tua domanda"
          style={{ flex: 1, minHeight: 44, maxHeight: 128, borderWidth: 1, borderColor: t.border, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, color: t.text, fontSize: 15 }}
        />
        <Pressable
          accessibilityRole="button" accessibilityLabel="Invia" disabled={disabled} onPress={send}
          style={{ width: 44, height: 44, borderRadius: 8, backgroundColor: t.brand, opacity: disabled ? 0.5 : 1, alignItems: "center", justifyContent: "center" }}
        >
          <Icon name="send" size={20} color={t.onBrand} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
