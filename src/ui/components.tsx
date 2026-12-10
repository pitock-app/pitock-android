import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Image } from "expo-image";
import { NavigationContext, NavigationRouteContext } from "expo-router/react-navigation";
import { createContext, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from "react";
import {
  KeyboardAvoidingView, Linking, Pressable, RefreshControl, ScrollView, Text, TextInput, View,
  type DimensionValue, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle,
} from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaFrame, useSafeAreaInsets } from "react-native-safe-area-context";
import { errorMessage } from "@/lib/errors";
import { LEGAL_URL, PRIVACY_URL, TERMS_URL } from "@/lib/legal";
import { capitalize, formatDate } from "@/lib/format";
import { Icon, type IconName } from "./icons";
import { PULSE, SPIN, TRANSITION } from "./motion";
import { useTheme, type Theme } from "./theme";
import { alpha, em, tokens, type TextSize } from "./tokens";

const { radius, text: TEXT, fontWeight: WEIGHT, shadow } = tokens;

// ---------------------------------------------------------------- testo

type Tone = "text" | "muted" | "danger" | "good" | "warn" | "primary" | "brand";
const TONE: Record<Tone, keyof Theme> = {
  text: "foreground", muted: "mutedForeground", danger: "destructive", good: "saving",
  warn: "ring", primary: "primary", brand: "brand",
};

/** font-size e line-height della scala Tailwind; fuori scala line-height 1.5 (preflight). */
export function textStyle(size: number | TextSize = "base"): TextStyle {
  if (typeof size === "string") return TEXT[size];
  const named = Object.values(TEXT).find((s) => s.fontSize === size);
  return named ?? { fontSize: size, lineHeight: size * tokens.lineHeightDefault };
}

/**
 * Testo della web: Roboto di sistema (lo stesso che Chrome Android usa per `system-ui`),
 * pesi numerici, line-height in dp, nessun padding del font e nessuna scala di sistema
 * (riferimento catturato con testo al 100%, vedi design-system.md).
 */
export function Txt({
  size = "base", weight, bold, tone = "text", tracking, style, ...props
}: TextProps & {
  size?: number | TextSize;
  weight?: keyof typeof WEIGHT;
  /** Storico: font-bold. */
  bold?: boolean;
  tone?: Tone;
  tracking?: keyof typeof tokens.tracking;
}) {
  const t = useTheme();
  const ts = textStyle(size);
  return (
    <Text
      allowFontScaling={false}
      textBreakStrategy="simple" // a capo "greedy" come Chrome
      {...props}
      style={[
        ts,
        {
          color: t[TONE[tone]] as string,
          fontWeight: WEIGHT[weight ?? (bold ? "bold" : "normal")],
          includeFontPadding: false,
          letterSpacing: tracking ? em(tokens.tracking[tracking], ts.fontSize as number) : undefined,
        },
        style,
      ]}
    />
  );
}

export const Label = ({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) => (
  // text-sm leading-none font-medium
  <Txt size="sm" weight="medium" style={[{ lineHeight: TEXT.sm.fontSize }, style]}>{children}</Txt>
);

// ---------------------------------------------------------------- pagina

/** Vero dentro la shell (tab): l'header trasparente di 56dp sta sopra il contenuto. */
export const ShellContext = createContext(false);
/** Altezza dell'header mobile (h-14). */
export const HEADER_HEIGHT = 56;

/**
 * Padding di `<main>` della web: pt-6, px max(1rem, safe-area), pb 6rem + safe-area (spazio sotto
 * la bottom nav fissa). Nella shell il contenuto scorre sotto header e nav, come la pagina sotto
 * l'header sticky e la nav fissa della web, quindi parte sotto barra di stato e header. Fuori
 * dalla shell la barra di stato è un padding di `Screen`, fuori dallo scroll.
 */
export function useContentInsets() {
  const insets = useSafeAreaInsets();
  const shell = useContext(ShellContext);
  return {
    paddingTop: (shell ? insets.top + HEADER_HEIGHT : 0) + 24,
    paddingBottom: insets.bottom + 96,
    paddingLeft: Math.max(16, insets.left),
    paddingRight: Math.max(16, insets.right),
  };
}

/** Logo della web: PNG (logo.png chiaro, logo-light.png scuro) + "Pitock" text-lg bold tracking-tight. */
const LOGO = { light: require("../../assets/logo.png"), dark: require("../../assets/logo-light.png") };
export function Logo({ size = 32, withName = true, color }: { size?: number; withName?: boolean; color?: string }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Image source={LOGO[t.scheme]} style={{ width: size, height: size }} accessibilityIgnoresInvertColors />
      {withName ? <Txt size="lg" weight="bold" tracking="tight" style={color ? { color } : undefined}>Pitock</Txt> : null}
    </View>
  );
}

const FOOTER_LINKS = [
  { label: "Privacy", url: PRIVACY_URL },
  { label: "Cookie", url: LEGAL_URL.replace(/\/legal$/, "/cookie") },
  { label: "Termini", url: TERMS_URL },
];

/**
 * SiteFooter della web: border-t, text-sm muted; riga a capo con gap-y-2 gap-x-6, px-5 py-4,
 * space-between: logo 24 (nome nel colore muted ereditato) e link Privacy, Cookie, Termini
 * (min-h-11, px-1, gap-x-4) + "© anno Pitock". Nella shell lascia libero lo spazio sotto la
 * bottom nav (pb 4rem + safe-area). Le pagine legali sono fuori dall'app: si aprono sul sito.
 */
export function SiteFooter() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const shell = useContext(ShellContext);
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: t.border, paddingBottom: shell ? 64 + insets.bottom : 0 }}>
      <View
        style={{
          flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between",
          rowGap: 8, columnGap: 24, paddingHorizontal: 20, paddingVertical: 16,
        }}
      >
        <Logo size={24} color={t.mutedForeground} />
        <View accessibilityLabel="Note legali" style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 16 }}>
          {FOOTER_LINKS.map((link) => (
            <Pressable
              key={link.label} accessibilityRole="link" onPress={() => void Linking.openURL(link.url)}
              style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 4, borderRadius: radius.md }}
            >
              <Txt size="sm" tone="muted">{link.label}</Txt>
            </Pressable>
          ))}
          <Txt size="sm" tone="muted">© {new Date().getFullYear()} Pitock</Txt>
        </View>
      </View>
    </View>
  );
}

export type Scrollable = {
  scrollTo?: (o: { y: number; animated: boolean }) => void;
  scrollToOffset?: (o: { offset: number; animated: boolean }) => void;
};
const scrollBus = new Map<string, Set<() => void>>();
/** Riporta in cima la scena della rotta `routeKey` (tocco sulla voce attiva o sul logo). */
export function scrollToTop(routeKey: string) {
  scrollBus.get(routeKey)?.forEach((top) => top());
}

/**
 * Tocco sulla voce della nav già attiva (o sul logo in Dashboard): lo scroll torna in cima senza
 * animazione, come la nuova navigazione della web. Vale per ScrollView e FlatList.
 */
export function useScrollToTopOnTabPress(ref: RefObject<Scrollable | null>) {
  // Contesti letti direttamente: fuori da una rotta (es. Screen di attesa nel layout radice)
  // sono undefined e l'hook non fa niente, invece di lanciare come useRoute().
  const navigation = useContext(NavigationContext);
  const route = useContext(NavigationRouteContext);
  useEffect(() => {
    if (!navigation || !route) return;
    const top = () => {
      ref.current?.scrollTo?.({ y: 0, animated: false });
      ref.current?.scrollToOffset?.({ offset: 0, animated: false });
    };
    const set = scrollBus.get(route.key) ?? new Set();
    scrollBus.set(route.key, set.add(top));
    // Fuori dalle tab l'evento non arriva mai: il listener resta inerte.
    const off = (navigation as unknown as { addListener: (e: "tabPress", cb: () => void) => () => void })
      .addListener("tabPress", () => navigation.isFocused() && top());
    return () => {
      set.delete(top);
      off();
    };
  }, [navigation, route?.key, ref]); // eslint-disable-line react-hooks/exhaustive-deps
}

/**
 * Pagina della web: `<main>` (alto almeno quanto il viewport, come `min-h-dvh`) e SiteFooter
 * sotto, nello stesso scroll. `top`: fuori dalla shell, lascia la barra di stato sopra lo scroll.
 */
export function Screen({
  children, top, onRefresh, gap = 24,
}: { children: ReactNode; top?: boolean; onRefresh?: () => Promise<unknown>; gap?: number }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const frame = useSafeAreaFrame();
  const shell = useContext(ShellContext);
  const padding = useContentInsets();
  const statusBar = !shell && top ? insets.top : 0;
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToTopOnTabPress(scroll);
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
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: t.background, paddingTop: statusBar }}>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        overScrollMode="never"
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing} onRefresh={() => void refresh()} progressViewOffset={padding.paddingTop - 24}
            />
          ) : undefined
        }
      >
        <View style={{ gap, ...padding, minHeight: frame.height - statusBar }}>{children}</View>
        <SiteFooter />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ---------------------------------------------------------------- card

/** `ring-1 ring-foreground/10`: anello esterno di 1px, non un bordo. */
export const ring = (color: string, width = 1) => `0 0 0 ${width}px ${color}`;

/**
 * Card della web: bg-card, ring-1 foreground/10, rounded-xl, py e gap = --card-spacing
 * (16, `size="sm"` 12), testo text-sm. Header e contenuto con px = --card-spacing.
 */
export function Card({
  title, hint, description, action, footer, size = "default", children, style,
}: {
  title?: string;
  /** Storico: CardDescription. */
  hint?: string;
  description?: string;
  action?: ReactNode;
  footer?: ReactNode;
  size?: "default" | "sm";
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const s = size === "sm" ? 12 : 16;
  const desc = description ?? hint;
  return (
    <View
      style={[
        {
          backgroundColor: t.card, borderRadius: radius.xl, paddingTop: s, paddingBottom: footer ? 0 : s,
          gap: s, overflow: "hidden", boxShadow: ring(alpha(t.foreground, 0.1)),
        },
        style,
      ]}
    >
      {title || desc || action ? (
        <View style={{ paddingHorizontal: s, flexDirection: "row", gap: 4, alignItems: "flex-start" }}>
          <View style={{ flex: 1, gap: 4 }}>
            {title ? (
              // text-base leading-snug font-medium (sm: text-sm)
              <Txt
                size={size === "sm" ? "sm" : "base"} weight="medium" accessibilityRole="header"
                style={{ lineHeight: (size === "sm" ? 14 : 16) * tokens.leading.snug, color: t.cardForeground }}
              >
                {title}
              </Txt>
            ) : null}
            {desc ? <Txt size="sm" tone="muted">{desc}</Txt> : null}
          </View>
          {action}
        </View>
      ) : null}
      {children ? <View style={{ paddingHorizontal: s }}>{children}</View> : null}
      {footer ? (
        <View
          style={{
            backgroundColor: alpha(t.muted, 0.5), borderTopWidth: 1, borderTopColor: t.border, padding: s,
            flexDirection: "row", alignItems: "center",
          }}
        >
          {footer}
        </View>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- pulsanti

export type ButtonVariant = "default" | "outline" | "secondary" | "ghost" | "destructive" | "link";
export type ButtonSize = "default" | "xs" | "sm" | "lg" | "icon" | "icon-xs" | "icon-sm" | "icon-lg";

// h, px, gap, raggio, testo, icona: classi di buttonVariants.size
const SIZE: Record<ButtonSize, { h: number; px: number; gap: number; r: number; text: number | TextSize; icon: number }> = {
  default: { h: 32, px: 10, gap: 6, r: radius.lg, text: "sm", icon: 16 },
  xs: { h: 24, px: 8, gap: 4, r: Math.min(radius.md, 10), text: "xs", icon: 12 },
  sm: { h: 28, px: 10, gap: 4, r: Math.min(radius.md, 12), text: 12.8, icon: 14 },
  lg: { h: 36, px: 10, gap: 6, r: radius.lg, text: "sm", icon: 16 },
  icon: { h: 32, px: 0, gap: 0, r: radius.lg, text: "sm", icon: 16 },
  "icon-xs": { h: 24, px: 0, gap: 0, r: Math.min(radius.md, 10), text: "sm", icon: 12 },
  "icon-sm": { h: 28, px: 0, gap: 0, r: Math.min(radius.md, 12), text: "sm", icon: 16 },
  "icon-lg": { h: 36, px: 0, gap: 0, r: radius.lg, text: "sm", icon: 16 },
};

function buttonLook(t: Theme, variant: ButtonVariant, brand: boolean) {
  const dark = t.scheme === "dark";
  if (brand) return { bg: t.brand, fg: t.brandForeground, border: "transparent" };
  switch (variant) {
    case "default": return { bg: t.primary, fg: t.primaryForeground, border: "transparent" };
    case "outline": return dark
      ? { bg: alpha(t.input, 0.3), fg: t.foreground, border: t.input }
      : { bg: t.background, fg: t.foreground, border: t.border };
    case "secondary": return { bg: t.secondary, fg: t.secondaryForeground, border: "transparent" };
    case "ghost": return { bg: "transparent", fg: t.foreground, border: "transparent" };
    case "destructive": return { bg: alpha(t.destructive, dark ? 0.2 : 0.1), fg: t.destructive, border: "transparent" };
    case "link": return { bg: "transparent", fg: t.primary, border: "transparent" };
  }
}

const LEGACY: Record<"primary" | "brand" | "secondary" | "danger", { variant: ButtonVariant; brand?: boolean }> = {
  primary: { variant: "default" }, brand: { variant: "default", brand: true },
  secondary: { variant: "outline" }, danger: { variant: "destructive" },
};

/**
 * Button della web (base-ui + cva). Pressed = `active:translate-y-px` con `transition-all`
 * 150ms; niente hover né ripple (touch). Disabled: opacità 0.5. `brand` = classi
 * `bg-brand text-brand-foreground` usate dalla web per le azioni principali.
 * Quasi tutti i pulsanti della web hanno `h-11`: passare `style={{ height: 44 }}`.
 * API storica: `title` + `kind` (altezza 44).
 */
export function Button({
  title, children, icon, iconRight, onPress, variant: v, size = "default", brand: b, kind, busy, disabled,
  style, textStyle: ts, accessibilityLabel,
}: {
  title?: string;
  children?: ReactNode;
  icon?: IconName;
  iconRight?: IconName;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  brand?: boolean;
  /** Storico. */
  kind?: keyof typeof LEGACY;
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
}) {
  const t = useTheme();
  const [pressed, setPressed] = useState(false);
  const legacy = kind ? LEGACY[kind] : title !== undefined && !v ? LEGACY.primary : undefined;
  const variant = v ?? legacy?.variant ?? "default";
  const look = buttonLook(t, variant, b ?? legacy?.brand ?? false);
  const sz = SIZE[size];
  const off = Boolean(busy || disabled);
  const label = title ?? children;
  const iconOf = (name: IconName) => <Icon name={name} size={sz.icon} color={look.fg} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: off, busy: Boolean(busy) }}
      disabled={off}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={[{ height: legacy ? 44 : sz.h, width: sz.px ? undefined : sz.h }, style]}
    >
      <Animated.View
        style={[
          {
            flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: sz.gap,
            paddingHorizontal: sz.px,
            // bordo trasparente + bg-clip-padding: lo sfondo sta dentro il bordo di 1px
            ...(look.border === "transparent"
              ? { borderWidth: 0, margin: 1, borderRadius: sz.r - 1 }
              : { borderWidth: 1, borderColor: look.border, borderRadius: sz.r }),
            backgroundColor: look.bg, opacity: off ? tokens.opacity.disabled : 1,
            transform: [{ translateY: pressed ? 1 : 0 }],
          },
          TRANSITION.all,
        ]}
      >
        {busy ? <Spinner size={sz.icon} color={look.fg} /> : icon ? iconOf(icon) : null}
        {typeof label === "string" ? (
          <Txt
            size={sz.text} weight="medium" numberOfLines={1}
            style={[{ color: look.fg, textDecorationLine: variant === "link" ? "none" : undefined }, ts]}
          >
            {label}
          </Txt>
        ) : (
          label
        )}
        {iconRight ? iconOf(iconRight) : null}
      </Animated.View>
    </Pressable>
  );
}

// ---------------------------------------------------------------- campi

/**
 * Input e Textarea della web: border-input, rounded-lg, px-2.5, text-base, bg trasparente
 * (dark input/30). Focus: border-ring + anello 3px ring/50. Errore (`invalid`): border
 * destructive + anello 3px destructive/20 (dark /50 e /40). Il colore del bordo ha
 * `transition-colors` 150ms, l'anello no.
 */
export function Input({
  invalid, height = 32, style, inputStyle, onFocus, onBlur, editable = true, multiline, ...props
}: TextInputProps & {
  invalid?: boolean;
  /** h-8 di default; la web usa quasi sempre h-11 (44). */
  height?: number;
  style?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
}) {
  const t = useTheme();
  const dark = t.scheme === "dark";
  const [focus, setFocus] = useState(false);
  const border = invalid ? (dark ? alpha(t.destructive, 0.5) : t.destructive) : focus ? t.ring : t.input;
  const ringColor = invalid ? alpha(t.destructive, dark ? 0.4 : 0.2) : focus ? alpha(t.ring, 0.5) : undefined;
  return (
    <Animated.View
      style={[
        {
          minHeight: multiline ? 64 : height, height: multiline ? undefined : height, borderWidth: 1, borderColor: border,
          borderRadius: radius.lg, overflow: "hidden",
          backgroundColor: !editable ? alpha(t.input, dark ? 0.8 : 0.5) : dark ? alpha(t.input, 0.3) : "transparent",
          opacity: editable ? 1 : tokens.opacity.disabled, boxShadow: ringColor ? ring(ringColor, 3) : undefined,
        },
        TRANSITION.colors,
        style,
      ]}
    >
      <TextInput
        allowFontScaling={false}
        textBreakStrategy="simple"
        placeholderTextColor={t.mutedForeground}
        cursorColor={t.foreground}
        underlineColorAndroid="transparent"
        editable={editable}
        multiline={multiline}
        {...props}
        onFocus={(e) => { setFocus(true); onFocus?.(e); }}
        onBlur={(e) => { setFocus(false); onBlur?.(e); }}
        style={[
          TEXT.base,
          {
            flex: 1, color: t.foreground, includeFontPadding: false, paddingHorizontal: 10,
            paddingVertical: multiline ? 8 : 4, textAlignVertical: multiline ? "top" : "center",
          },
          inputStyle,
        ]}
      />
    </Animated.View>
  );
}

/** Label + Input h-11 in colonna con gap-1.5, come i form della web. */
export function Field({ label, invalid, ...props }: TextInputProps & { label: string; invalid?: boolean }) {
  return (
    <View style={{ gap: 6, flexGrow: 1, flexBasis: 100 }}>
      <Label>{label}</Label>
      <Input accessibilityLabel={label} height={44} invalid={invalid} {...props} />
    </View>
  );
}

export const Row = ({ children }: { children: ReactNode }) => (
  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, alignItems: "flex-end" }}>
    {children}
  </View>
);

// ---------------------------------------------------------------- tabs

/**
 * TabsList + TabsTrigger della web (variant default): contenitore bg-muted h-8 p-[3px]
 * rounded-lg; voce attiva bg-background (dark: input/30 con bordo input) + shadow-sm,
 * testo text-sm font-medium.
 */
export function Tabs<T extends string>({
  value, options, labels, onChange, style,
}: {
  value: T;
  options: readonly T[];
  labels?: Partial<Record<T, string>>;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const dark = t.scheme === "dark";
  // Lista w-fit con voci flex-1: tutte larghe quanto la più larga (etichetta + px-1.5 + bordo).
  const [widest, setWidest] = useState(0);
  return (
    <View
      accessibilityRole="tablist"
      style={[{ flexDirection: "row", height: 32, padding: 3, borderRadius: radius.lg, backgroundColor: t.muted, alignSelf: "flex-start" }, style]}
    >
      {options.map((o) => {
        const on = o === value;
        return (
          <Pressable
            key={o} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(o)}
            style={{ flexGrow: 1, height: 25, minWidth: widest }}
          >
            <Animated.View
              style={[
                {
                  flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 6, paddingVertical: 2,
                  borderRadius: radius.md, borderWidth: 1,
                  borderColor: on && dark ? t.input : "transparent",
                  backgroundColor: on ? (dark ? alpha(t.input, 0.3) : t.background) : "transparent",
                  boxShadow: on ? shadow.sm : undefined,
                },
                TRANSITION.all,
              ]}
            >
              <Txt
                size="sm" weight="medium" tone={on ? "text" : "muted"} numberOfLines={1}
                onLayout={(e) => {
                  const w = e.nativeEvent.layout.width + 6 * 2 + 2;
                  setWidest((prev) => Math.max(prev, w));
                }}
              >
                {labels?.[o] ?? o}
              </Txt>
            </Animated.View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Scelta singola (storico). Con `none` si può anche non scegliere niente. */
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
    <View style={{ gap: 6 }}>
      {hideLabel ? null : <Label>{label}</Label>}
      <ScrollView
        horizontal
        overScrollMode="never"
        style={{ backgroundColor: t.muted, borderRadius: radius.full, flexGrow: 0 }}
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
                minHeight: 36, justifyContent: "center", paddingHorizontal: 12, borderRadius: radius.full,
                backgroundColor: selected ? t.card : "transparent", boxShadow: selected ? shadow.sm : undefined,
              }}
            >
              <Txt size="sm" weight="medium" tone={selected ? "text" : "muted"}>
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
    <View style={{ gap: 6, flexGrow: 1, flexBasis: 140 }}>
      <Label>{label}</Label>
      {/* Come il campo data del sito: aspetto da campo di testo, il calendario si apre al tocco. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ? formatDate(`${value}T12:00:00Z`) : "nessuna data"}`}
        onPress={open}
        style={{
          height: 44, borderWidth: 1, borderColor: t.input, borderRadius: radius.lg, paddingHorizontal: 10,
          backgroundColor: t.scheme === "dark" ? alpha(t.input, 0.3) : "transparent", flexDirection: "row",
          alignItems: "center", justifyContent: "space-between",
        }}
      >
        <Txt tone={value ? "text" : "muted"}>
          {value ? formatDate(`${value}T12:00:00Z`) : "Scegli la data"}
        </Txt>
        <Icon name="calendar" size={16} color={t.foreground} />
      </Pressable>
      {clearable && value ? (
        <Button kind="secondary" title="Togli la data" onPress={() => onChange("")} />
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------- stati

/** Loader2 con animate-spin (1s linear infinite). */
export const Spinner = ({ size = 16, color }: { size?: number; color: string }) => (
  <Animated.View style={[{ width: size, height: size }, SPIN]}>
    <Icon name="loader-circle" size={size} color={color} />
  </Animated.View>
);

/** Skeleton della web: bg-muted, rounded-md, animate-pulse. */
export function Skeleton({
  width = "100%", height, radius: r = radius.md, style,
}: { width?: DimensionValue; height: number; radius?: number; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <Animated.View style={[{ width, height, borderRadius: r, backgroundColor: t.muted }, PULSE, style]} />;
}

/** `(app)/loading.tsx` della web: titolo, sottotitolo e due blocchi. */
export const Loading = ({ label = "Caricamento…" }: { label?: string }) => (
  <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityLiveRegion="polite" style={{ gap: 16 }}>
    <Skeleton width={192} height={32} />
    <Skeleton width={288} height={16} style={{ maxWidth: "100%" }} />
    <Skeleton height={160} radius={radius.xl} />
    <Skeleton height={160} radius={radius.xl} />
  </View>
);

/** Errore in linea: `text-destructive text-sm`. */
export const ErrorText = ({ error }: { error: unknown }) =>
  error ? (
    <Txt size="sm" tone="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
      {typeof error === "string" ? error : errorMessage(error)}
    </Txt>
  ) : null;

/**
 * ErrorState della web: riquadro border-destructive/30 rounded-xl px-6 py-12, icona in
 * cerchio destructive/10, titolo text-lg semibold, testo muted text-sm, "Riprova" outline h-11.
 */
export function ErrorState({
  title = "Qualcosa è andato storto", description = "Si è verificato un errore imprevisto. Riprova tra poco.", onRetry,
}: { title?: string; description?: string; onRetry?: () => void }) {
  const t = useTheme();
  return (
    <View
      accessibilityRole="alert"
      style={{
        borderWidth: 1, borderColor: alpha(t.destructive, 0.3), borderRadius: radius.xl, paddingHorizontal: 24,
        paddingVertical: 48, gap: 12, alignItems: "center", justifyContent: "center",
      }}
    >
      <View style={{ width: 48, height: 48, borderRadius: radius.full, backgroundColor: alpha(t.destructive, 0.1), alignItems: "center", justifyContent: "center" }}>
        <Icon name="triangle-alert" size={24} color={t.destructive} />
      </View>
      <Txt size="lg" weight="semibold" accessibilityRole="header" style={{ textAlign: "center" }}>{title}</Txt>
      <Txt size="sm" tone="muted" style={{ textAlign: "center", maxWidth: 384 }}>{description}</Txt>
      {onRetry ? <Button variant="outline" icon="rotate-cw" style={{ height: 44 }} onPress={onRetry}>Riprova</Button> : null}
    </View>
  );
}

/** Storico: errore con "Riprova" (testo dell'errore reale come descrizione). */
export const ErrorCard = ({ error, retry }: { error: unknown; retry: () => unknown }) => (
  <ErrorState description={typeof error === "string" ? error : errorMessage(error)} onRetry={() => void retry()} />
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
        flexDirection: "row", gap: 12, alignItems: "center", minHeight: onPress ? 44 : 0,
        paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: t.border,
      }}
    >
      <View style={{ flex: 1 }}>
        <Txt size="sm">{title}</Txt>
        {detail ? <Txt size="xs" tone="muted">{detail}</Txt> : null}
      </View>
      {value ? <Txt size="sm" weight="semibold" tone={tone}>{value}</Txt> : null}
      {onPress ? <Icon name="chevron-right" size={16} color={t.mutedForeground} /> : null}
    </Pressable>
  );
}

/**
 * PageHeader della web: h1 text-2xl font-bold tracking-tight, descrizione muted text-sm mt-1,
 * azioni a destra (gap-2). Il mb-6 della web è il `gap` di Screen.
 */
export const PageHeader = ({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) => (
  <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 16 }}>
    <View>
      <Txt size="2xl" weight="bold" tracking="tight" accessibilityRole="header">{title}</Txt>
      {description ? <Txt size="sm" tone="muted" style={{ marginTop: 4 }}>{description}</Txt> : null}
    </View>
    {actions ? <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>{actions}</View> : null}
  </View>
);

export type BadgeVariant = "default" | "secondary" | "destructive" | "outline" | "ghost" | "brand";

/**
 * Badge della web: h-5, rounded-4xl, bordo 1 trasparente, px-2 py-0.5, text-xs font-medium,
 * icona 12. `brand` = `bg-brand text-brand-foreground` (StatusBadge "estratto").
 * API storica: `kind` brand/outline/danger (default outline).
 */
export function Badge({
  label, variant, kind = "outline", icon, spin,
}: {
  label: string;
  variant?: BadgeVariant;
  kind?: "brand" | "outline" | "danger";
  icon?: IconName;
  /** Icona Loader2 animate-spin (stato "in elaborazione"). */
  spin?: boolean;
}) {
  const t = useTheme();
  const v: BadgeVariant = variant ?? (kind === "danger" ? "destructive" : kind);
  const look = {
    default: { bg: t.primary, fg: t.primaryForeground, border: "transparent" },
    secondary: { bg: t.secondary, fg: t.secondaryForeground, border: "transparent" },
    destructive: { bg: alpha(t.destructive, t.scheme === "dark" ? 0.2 : 0.1), fg: t.destructive, border: "transparent" },
    outline: { bg: "transparent", fg: t.foreground, border: t.border },
    ghost: { bg: "transparent", fg: t.foreground, border: "transparent" },
    brand: { bg: t.brand, fg: t.brandForeground, border: "transparent" },
  }[v];
  return (
    <View
      style={{
        flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, alignSelf: "flex-start",
        height: 20, borderRadius: radius["4xl"], borderWidth: 1, borderColor: look.border, backgroundColor: look.bg,
        paddingHorizontal: 8, paddingVertical: 2, overflow: "hidden",
      }}
    >
      {spin ? <Spinner size={12} color={look.fg} /> : icon ? <Icon name={icon} size={12} color={look.fg} /> : null}
      <Txt size="xs" weight="medium" numberOfLines={1} style={{ color: look.fg }}>{label}</Txt>
    </View>
  );
}

/**
 * EmptyState della web: bordo tratteggiato rounded-xl px-6 py-12 gap-3, icona 24 in cerchio
 * bg-muted 48, titolo text-lg semibold, testo muted text-sm max-w-sm, azione.
 */
export function EmptyState({
  icon, title, description, action,
}: { icon?: IconName; title: string; description?: string; action?: ReactNode }) {
  const t = useTheme();
  return (
    <View
      style={{
        borderWidth: 1, borderStyle: "dashed", borderColor: t.border, borderRadius: radius.xl,
        paddingHorizontal: 24, paddingVertical: 48, gap: 12, alignItems: "center", justifyContent: "center",
      }}
    >
      {icon ? (
        <View style={{ width: 48, height: 48, borderRadius: radius.full, backgroundColor: t.muted, alignItems: "center", justifyContent: "center" }}>
          <Icon name={icon} size={24} color={t.mutedForeground} />
        </View>
      ) : null}
      <Txt size="lg" weight="semibold" accessibilityRole="header" style={{ textAlign: "center" }}>{title}</Txt>
      {description ? <Txt size="sm" tone="muted" style={{ textAlign: "center", maxWidth: 384 }}>{description}</Txt> : null}
      {action}
    </View>
  );
}
