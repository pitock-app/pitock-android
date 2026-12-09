import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useState, type ReactNode } from "react";
import {
  ActivityIndicator, KeyboardAvoidingView, Pressable, RefreshControl, ScrollView, Text, TextInput,
  View, type TextInputProps, type TextProps,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errorMessage } from "@/lib/errors";
import { capitalize, formatDate } from "@/lib/format";
import { useTheme } from "./theme";

type Tone = "text" | "muted" | "danger" | "good" | "warn" | "primary";

export function Txt({
  size = 15, bold, tone = "text", style, ...props
}: TextProps & { size?: number; bold?: boolean; tone?: Tone }) {
  const t = useTheme();
  return (
    <Text
      {...props}
      style={[{ color: t[tone], fontSize: size, fontWeight: bold ? "700" : "400" }, style]}
    />
  );
}

/** Pagina a scorrimento. `top` aggiunge lo spazio della barra di stato se manca l'intestazione. */
export function Screen({
  children, top, onRefresh,
}: { children: ReactNode; top?: boolean; onRefresh?: () => Promise<unknown> }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh?.();
    } finally {
      setRefreshing(false);
    }
  };
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: t.bg }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 16,
          gap: 14,
          paddingTop: top ? insets.top + 24 : 16,
          paddingBottom: insets.bottom + 24,
          paddingLeft: insets.left + 16,
          paddingRight: insets.right + 16,
        }}
        refreshControl={
          onRefresh ? (
            <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
          ) : undefined
        }
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Card({
  title, hint, children,
}: { title?: string; hint?: string; children?: ReactNode }) {
  const t = useTheme();
  return (
    <View
      style={{
        backgroundColor: t.card, borderColor: t.border, borderWidth: 1, borderRadius: 16,
        padding: 16, gap: 10,
      }}
    >
      {title ? <Txt bold size={17} accessibilityRole="header">{title}</Txt> : null}
      {hint ? <Txt tone="muted" size={13}>{hint}</Txt> : null}
      {children}
    </View>
  );
}

export function Button({
  title, onPress, kind = "primary", busy, disabled,
}: {
  title: string;
  onPress: () => void;
  kind?: "primary" | "secondary" | "danger";
  busy?: boolean;
  disabled?: boolean;
}) {
  const t = useTheme();
  const off = Boolean(busy || disabled);
  const color = kind === "primary" ? t.onPrimary : kind === "danger" ? t.danger : t.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: Boolean(busy) }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 48, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12,
        alignItems: "center", justifyContent: "center",
        backgroundColor: kind === "primary" ? t.primary : "transparent",
        borderWidth: kind === "primary" ? 0 : 1,
        borderColor: kind === "danger" ? t.danger : t.border,
        opacity: off ? 0.5 : pressed ? 0.8 : 1,
      })}
    >
      {busy ? (
        <ActivityIndicator color={color} />
      ) : (
        <Text style={{ color, fontWeight: "700", fontSize: 15, textAlign: "center" }}>{title}</Text>
      )}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: 4, flexGrow: 1, flexBasis: 100 }}>
      <Txt size={13} tone="muted">{label}</Txt>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={t.muted}
        {...props}
        style={{
          minHeight: 48, borderWidth: 1, borderColor: t.border, borderRadius: 12,
          paddingHorizontal: 12, paddingVertical: 10, color: t.text, backgroundColor: t.bg,
          fontSize: 16, textAlignVertical: props.multiline ? "top" : "center",
        }}
      />
    </View>
  );
}

export const Row = ({ children }: { children: ReactNode }) => (
  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "flex-end" }}>
    {children}
  </View>
);

/** Scelta singola. Con `none` si può anche non scegliere niente. */
export function Choice<T extends string>({
  label, options, value, onChange, none, labels,
}: {
  label: string;
  options: readonly T[];
  value: T | null;
  onChange: (value: T | null) => void;
  none?: string;
  labels?: Partial<Record<T, string>>;
}) {
  const t = useTheme();
  const all: (T | null)[] = none ? [null, ...options] : [...options];
  return (
    <View style={{ gap: 4 }}>
      <Txt size={13} tone="muted">{label}</Txt>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
        contentContainerStyle={{ gap: 8 }}
      >
        {all.map((option) => {
          const selected = option === value;
          return (
            <Pressable
              key={option ?? "_none"}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => onChange(option)}
              style={{
                minHeight: 48, justifyContent: "center", paddingHorizontal: 14, borderRadius: 24,
                borderWidth: 1,
                borderColor: selected ? t.primary : t.border,
                backgroundColor: selected ? t.soft : t.card,
              }}
            >
              <Txt size={14} bold={selected} tone={selected ? "primary" : "text"}>
                {option === null ? none : (labels?.[option] ?? capitalize(option))}
              </Txt>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Il selettore Android usa il fuso del telefono: si scambiano solo anno, mese e giorno. */
export function DateField({
  label, value, onChange, clearable,
}: { label: string; value: string; onChange: (day: string) => void; clearable?: boolean }) {
  const open = () => {
    const [y, m, d] = value.split("-").map(Number);
    DateTimePickerAndroid.open({
      mode: "date",
      value: y && m && d ? new Date(y, m - 1, d, 12) : new Date(),
      onValueChange: (_event, date) => {
        const two = (n: number) => String(n).padStart(2, "0");
        onChange(`${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`);
      },
    });
  };
  return (
    <View style={{ gap: 4, flexGrow: 1 }}>
      <Txt size={13} tone="muted">{label}</Txt>
      <Button
        kind="secondary"
        title={value ? formatDate(`${value}T12:00:00Z`) : "Scegli la data"}
        onPress={open}
      />
      {clearable && value ? (
        <Button kind="secondary" title="Togli la data" onPress={() => onChange("")} />
      ) : null}
    </View>
  );
}

export const Loading = ({ label = "Caricamento…" }: { label?: string }) => {
  const t = useTheme();
  return (
    <View style={{ padding: 32, gap: 12, alignItems: "center" }} accessibilityLiveRegion="polite">
      <ActivityIndicator color={t.primary} size="large" />
      <Txt tone="muted">{label}</Txt>
    </View>
  );
};

export const ErrorText = ({ error }: { error: unknown }) =>
  error ? (
    <Txt tone="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
      {typeof error === "string" ? error : errorMessage(error)}
    </Txt>
  ) : null;

export const ErrorCard = ({ error, retry }: { error: unknown; retry: () => unknown }) => (
  <Card>
    <ErrorText error={error} />
    <Button kind="secondary" title="Riprova" onPress={() => void retry()} />
  </Card>
);

/** Riga con testo a sinistra e valore a destra; si può premere se c'è `onPress`. */
export function Line({
  title, detail, value, tone, onPress,
}: { title: string; detail?: string; value?: string; tone?: Tone; onPress?: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessible
      accessibilityRole={onPress ? "button" : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={{
        flexDirection: "row", gap: 12, alignItems: "center", minHeight: onPress ? 48 : 0,
        paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: t.border,
      }}
    >
      <View style={{ flex: 1 }}>
        <Txt>{title}</Txt>
        {detail ? <Txt size={13} tone="muted">{detail}</Txt> : null}
      </View>
      {value ? <Txt bold tone={tone}>{value}</Txt> : null}
      {onPress ? <Txt tone="muted">›</Txt> : null}
    </Pressable>
  );
}
