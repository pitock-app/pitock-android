import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Line, Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { Txt } from "./components";
import { DURATION, EASING } from "./motion";
import { useTheme } from "./theme";
import { tokens } from "./tokens";

type Kind = "normal" | "success" | "error" | "info" | "warning";
type Item = { id: number; kind: Kind; message: string };

const S = tokens.sonner;
let current: Item | null = null;
let nextId = 1;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<(item: Item | null) => void>();
const emit = () => listeners.forEach((l) => l(current));

// shortcut: un toast alla volta (il nuovo sostituisce il vecchio); sonner ne impila fino a 3
// scalati e sollevati di 14px. Da fare se una schermata ne mostra più di uno insieme.
function show(kind: Kind, message: string) {
  current = { id: nextId++, kind, message };
  emit();
  clearTimeout(timer);
  timer = setTimeout(dismiss, S.toastLifetime);
}
function dismiss() {
  clearTimeout(timer);
  current = null;
  emit();
}

/** Toast di sonner come nella web (`richColors`, `closeButton`, `top-center`). */
export const toast = Object.assign((message: string) => show("normal", message), {
  success: (message: string) => show("success", message),
  error: (message: string) => show("error", message),
  info: (message: string) => show("info", message),
  warning: (message: string) => show("warning", message),
  dismiss,
});

// Icone di sonner (piene, 20x20 in un box 16x16 con margini -3/-1/+4 come il CSS di sonner).
const ICON: Partial<Record<Kind, { box: string; d: string }>> = {
  success: { box: "0 0 20 20", d: "M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z" },
  warning: { box: "0 0 24 24", d: "M9.401 3.003c1.155-2 4.043-2 5.197 0l7.355 12.748c1.154 2-.29 4.5-2.599 4.5H4.645c-2.309 0-3.752-2.5-2.598-4.5L9.4 3.003zM12 8.25a.75.75 0 01.75.75v3.75a.75.75 0 01-1.5 0V9a.75.75 0 01.75-.75zm0 8.25a.75.75 0 100-1.5.75.75 0 000 1.5z" },
  info: { box: "0 0 20 20", d: "M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z" },
  error: { box: "0 0 20 20", d: "M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-5a.75.75 0 01.75.75v4.5a.75.75 0 01-1.5 0v-4.5A.75.75 0 0110 5zm0 10a1 1 0 100-2 1 1 0 000 2z" },
};

function ToastView({ item, removed, onGone }: { item: Item; removed: boolean; onGone: () => void }) {
  const t = useTheme();
  const c = S[t.scheme];
  const colors = item.kind === "normal"
    ? { bg: c.normalBg, border: c.normalBorder, fg: c.normalText }
    : { bg: c[`${item.kind}Bg`], border: c[`${item.kind}Border`], fg: c[`${item.kind}Text`] };
  const [h, setH] = useState(0);
  const y = useSharedValue(-1000);
  const opacity = useSharedValue(0);
  const ease = { duration: DURATION.toast, easing: EASING.css };

  // Ingresso: da translateY(-100%) e opacità 0, transizione 400ms ease.
  useEffect(() => {
    if (!h) return;
    y.value = -h;
    y.value = withTiming(0, ease);
    opacity.value = withTiming(1, ease);
  }, [h]); // eslint-disable-line react-hooks/exhaustive-deps

  // Uscita (scadenza o X): verso translateY(-100%) e opacità 0 in 400ms, ma sonner smonta
  // dopo 200ms, a metà transizione.
  useEffect(() => {
    if (!removed) return;
    y.value = withTiming(-h, ease);
    opacity.value = withTiming(0, ease);
    const timeout = setTimeout(onGone, S.timeBeforeUnmount);
    return () => clearTimeout(timeout);
  }, [removed]); // eslint-disable-line react-hooks/exhaustive-deps

  // Swipe verso l'alto (posizione top): oltre 45px o velocità > 0.11 px/ms esce con
  // swipe-out-up 200ms ease-out; altrimenti torna a posto con la transizione di 400ms.
  const pan = Gesture.Pan()
    .activeOffsetY([-4, 4])
    .onUpdate((e) => {
      y.value = Math.min(0, e.translationY);
    })
    .onEnd((e) => {
      const amount = Math.min(0, e.translationY);
      if (Math.abs(amount) >= S.swipeThreshold || Math.abs(e.velocityY) / 1000 > 0.11) {
        const out = { duration: 200, easing: EASING.cssOut };
        y.value = withTiming(amount - h, out);
        opacity.value = withTiming(0, out, () => scheduleOnRN(onGone));
      } else {
        y.value = withTiming(0, ease);
      }
    });

  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ translateY: y.value }] }));
  const icon = ICON[item.kind];
  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        accessibilityLiveRegion="polite"
        onLayout={(e) => setH(e.nativeEvent.layout.height)}
        style={[
          {
            flexDirection: "row", alignItems: "center", gap: S.gap, padding: S.padding, borderRadius: S.radius,
            borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, boxShadow: S.shadow,
          },
          style,
        ]}
      >
        {icon ? (
          <View style={{ width: 16, height: 16, marginLeft: -3, marginRight: 4, justifyContent: "center" }}>
            <Svg width={20} height={20} viewBox={icon.box} fill={colors.fg} style={{ marginLeft: -1 }}>
              <Path fillRule="evenodd" clipRule="evenodd" d={icon.d} />
            </Svg>
          </View>
        ) : null}
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Txt size={S.fontSize} weight="medium" style={{ color: colors.fg, lineHeight: S.fontSize * 1.5 }}>
            {item.message}
          </Txt>
        </View>
        <Pressable
          accessibilityRole="button" accessibilityLabel="Chiudi" hitSlop={12} onPress={dismiss}
          style={{
            position: "absolute", left: -7, top: -7, width: 20, height: 20, borderRadius: 10, borderWidth: 1,
            borderColor: colors.border, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center",
          }}
        >
          <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={colors.fg} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
            <Line x1="18" y1="6" x2="6" y2="18" />
            <Line x1="6" y1="6" x2="18" y2="18" />
          </Svg>
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

/**
 * Contenitore dei toast: in alto al centro, 16dp dai bordi e dalla barra di stato (offset mobile
 * di sonner). Va montato una volta per schermata (o nel layout delle tab).
 */
export function ToastHost() {
  const insets = useSafeAreaInsets();
  const [item, setItem] = useState(current);
  const [shown, setShown] = useState<Item | null>(current);
  useEffect(() => {
    listeners.add(setItem);
    return () => void listeners.delete(setItem);
  }, []);
  useEffect(() => {
    if (item) setShown(item);
  }, [item]);
  const removed = !item || item.id !== shown?.id;
  if (!shown) return null;
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute", top: insets.top + S.mobileViewportOffset, left: S.mobileViewportOffset,
        right: S.mobileViewportOffset, zIndex: tokens.zIndex.toast,
      }}
    >
      <ToastView
        key={shown.id}
        item={shown}
        removed={removed}
        onGone={() => {
          if (current?.id === shown.id) dismiss();
          setShown(null);
        }}
      />
    </View>
  );
}
