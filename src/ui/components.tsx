import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useState, type ReactNode } from "react";
import {
  ActivityIndicator, KeyboardAvoidingView, Pressable, RefreshControl, ScrollView, Text, TextInput,
  View, type TextInputProps, type TextProps,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { errorMessage } from "@/lib/errors";
import { capitalize, formatDate } from "@/lib/format";
import { Icon, type IconName } from "./icons";
import { RADIUS, useTheme } from "./theme";

type Tone = "text" | "muted" | "danger" | "good" | "warn" | "primary" | "brand";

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
        backgroundColor: t.card, borderColor: t.border, borderWidth: 1,
        borderRadius: RADIUS.card, padding: 16, gap: 12, elevation: 1,
        shadowColor: "#0f172a", shadowOpacity: 0.05, shadowRadius: 3, shadowOffset: { width: 0, height: 1 },
      }}
    >
      {title ? <Txt size={17} style={{ fontWeight: "600" }} accessibilityRole="header">{title}</Txt> : null}
      {hint ? <Txt tone="muted" size={14}>{hint}</Txt> : null}
      {children}
    </View>
  );
}

/**
 * Pulsanti del sito: `primary` inchiostro, `brand` ambra (azioni principali), `secondary`
 * con bordo, `danger` rosso tenue.
 */
export function Button({
  title, onPress, kind = "primary", busy, disabled,
}: {
  title: string;
  onPress: () => void;
  kind?: "primary" | "brand" | "secondary" | "danger";
  busy?: boolean;
  disabled?: boolean;
}) {
  const t = useTheme();
  const off = Boolean(busy || disabled);
  const look = {
    primary: { bg: t.primary, fg: t.onPrimary, border: t.primary },
    brand: { bg: t.brand, fg: t.onBrand, border: t.brand },
    secondary: { bg: t.card, fg: t.text, border: t.border },
    danger: { bg: t.dangerSoft, fg: t.danger, border: t.dangerSoft },
  }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: Boolean(busy) }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 48, borderRadius: RADIUS.control, paddingHorizontal: 16, paddingVertical: 10,
        alignItems: "center", justifyContent: "center", backgroundColor: look.bg,
        borderWidth: 1, borderColor: look.border, opacity: off ? 0.5 : pressed ? 0.8 : 1,
      })}
    >
      {busy ? (
        <ActivityIndicator color={look.fg} />
      ) : (
        <Text style={{ color: look.fg, fontWeight: "500", fontSize: 15, textAlign: "center" }}>
          {title}
        </Text>
      )}
    </Pressable>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: 4, flexGrow: 1, flexBasis: 100 }}>
      <Txt size={14} style={{ fontWeight: "500" }}>{label}</Txt>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={t.muted}
        {...props}
        style={{
          minHeight: 48, borderWidth: 1, borderColor: t.input, borderRadius: RADIUS.control,
          paddingHorizontal: 12, paddingVertical: 10, color: t.text, backgroundColor: t.card,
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
  label, options, value, onChange, none, labels, hideLabel,
}: {
  label: string;
  /** Etichetta solo per i lettori di schermo, come i tab del sito. */
  hideLabel?: boolean;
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
      {hideLabel ? null : <Txt size={14} style={{ fontWeight: "500" }}>{label}</Txt>}
      <ScrollView
        horizontal
        style={{ backgroundColor: t.soft, borderRadius: 999, flexGrow: 0 }}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
        contentContainerStyle={{ gap: 4, padding: 4 }}
      >
        {all.map((option) => {
          const selected = option === value;
          return (
            <Pressable
              key={option ?? "_none"}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              hitSlop={4}
              onPress={() => onChange(option)}
              style={{
                minHeight: 40, justifyContent: "center", paddingHorizontal: 16, borderRadius: 999,
                backgroundColor: selected ? t.card : "transparent",
                elevation: selected ? 1 : 0,
              }}
            >
              <Txt size={15} tone={selected ? "text" : "muted"} style={{ fontWeight: selected ? "600" : "400" }}>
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
  const t = useTheme();
  return (
    <View style={{ gap: 4, flexGrow: 1, flexBasis: 140 }}>
      <Txt size={14} style={{ fontWeight: "500" }}>{label}</Txt>
      {/* Come il campo data del sito: aspetto da campo di testo, il calendario si apre al tocco. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ? formatDate(`${value}T12:00:00Z`) : "nessuna data"}`}
        onPress={open}
        style={{
          minHeight: 48, borderWidth: 1, borderColor: t.input, borderRadius: RADIUS.control,
          paddingHorizontal: 12, backgroundColor: t.card, flexDirection: "row",
          alignItems: "center", justifyContent: "space-between",
        }}
      >
        <Txt size={16} tone={value ? "text" : "muted"}>
          {value ? formatDate(`${value}T12:00:00Z`) : "Scegli la data"}
        </Txt>
        <Icon name="calendar" size={18} color={t.text} />
      </Pressable>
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

/** Titolo e descrizione in cima a ogni pagina, come PageHeader del sito. */
export const PageHeader = ({ title, description }: { title: string; description?: string }) => (
  <View style={{ gap: 4, marginBottom: 4 }}>
    <Txt size={26} bold accessibilityRole="header">{title}</Txt>
    {description ? <Txt tone="muted" size={15}>{description}</Txt> : null}
  </View>
);

/** Etichetta piccola: `brand` piena (es. "Pronto"), `outline` con bordo, `danger` per gli errori. */
export function Badge({
  label, kind = "outline", icon,
}: { label: string; kind?: "brand" | "outline" | "danger"; icon?: IconName }) {
  const t = useTheme();
  const look = {
    brand: { bg: t.brand, fg: t.onBrand, border: t.brand },
    outline: { bg: "transparent", fg: t.text, border: t.border },
    danger: { bg: "transparent", fg: t.danger, border: t.danger },
  }[kind];
  return (
    <View
      style={{
        flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start",
        borderRadius: 999, borderWidth: 1, borderColor: look.border, backgroundColor: look.bg,
        paddingHorizontal: 8, paddingVertical: 2,
      }}
    >
      {icon ? <Icon name={icon} size={12} color={look.fg} /> : null}
      <Text style={{ color: look.fg, fontSize: 12, fontWeight: "500" }}>{label}</Text>
    </View>
  );
}

/** Stato vuoto del sito: riquadro tratteggiato, icona in un cerchio, titolo, testo e azione. */
export function EmptyState({
  icon, title, description, action,
}: { icon: IconName; title: string; description?: string; action?: ReactNode }) {
  const t = useTheme();
  return (
    <View
      style={{
        borderWidth: 1, borderStyle: "dashed", borderColor: t.border, borderRadius: RADIUS.card,
        padding: 24, gap: 10, alignItems: "center",
      }}
    >
      <View
        style={{
          width: 48, height: 48, borderRadius: 24, backgroundColor: t.soft, alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name={icon} size={22} color={t.muted} />
      </View>
      <Txt bold size={17} style={{ textAlign: "center" }}>{title}</Txt>
      {description ? (
        <Txt tone="muted" style={{ textAlign: "center" }}>{description}</Txt>
      ) : null}
      {action}
    </View>
  );
}
