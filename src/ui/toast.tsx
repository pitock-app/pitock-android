import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Line, Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { Txt } from "./components";
import { CSS_EASING, DURATION, EASING } from "./motion";
import { useTheme } from "./theme";
import { tokens } from "./tokens";

type Kind = "normal" | "success" | "error" | "info" | "warning";
/** Opzioni di sonner usate dalla web: testo sotto il titolo e un pulsante d'azione. */
export type ToastOptions = { description?: string; action?: { label: string; onClick: () => void } };
type Item = ToastOptions & { id: number; kind: Kind; message: string; removed: boolean; swiped: boolean };

const S = tokens.sonner;
let toasts: Item[] = []; // il più recente per primo, come sonner
let nextId = 1;
const listeners = new Set<(list: Item[]) => void>();
const emit = () => listeners.forEach((l) => l(toasts));

function show(kind: Kind, message: string, options: ToastOptions = {}) {
  const id = nextId++;
  toasts = [{ id, kind, message, ...options, removed: false, swiped: false }, ...toasts];
  emit();
  setTimeout(() => remove(id), S.toastLifetime);
  return id;
}
/** Uscita: transizione di 400ms, ma sonner smonta dopo 200ms. */
function remove(id: number, swiped = false) {
  if (!toasts.some((x) => x.id === id && !x.removed)) return;
  toasts = toasts.map((x) => (x.id === id ? { ...x, removed: true, swiped } : x));
  emit();
  setTimeout(() => {
    toasts = toasts.filter((x) => x.id !== id);
    emit();
  }, swiped ? 0 : S.timeBeforeUnmount);
}

/** Toast di sonner come nella web (`richColors`, `closeButton`, `top-center`). */
export const toast = Object.assign((message: string, options?: ToastOptions) => show("normal", message, options), {
  success: (message: string, options?: ToastOptions) => show("success", message, options),
  error: (message: string, options?: ToastOptions) => show("error", message, options),
  info: (message: string, options?: ToastOptions) => show("info", message, options),
  warning: (message: string, options?: ToastOptions) => show("warning", message, options),
  dismiss: (id?: number) => (id ? remove(id) : toasts.forEach((x) => remove(x.id))),
});

// Icone di sonner (piene, 20x20 in un box 16x16 con margini -3/-1/+4 come il CSS di sonner).
const ICON: Partial<Record<Kind, { box: string; d: string }>> = {
  success: { box: "0 0 20 20", d: "M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z" },
  warning: { box: "0 0 24 24", d: "M9.401 3.003c1.155-2 4.043-2 5.197 0l7.355 12.748c1.154 2-.29 4.5-2.599 4.5H4.645c-2.309 0-3.752-2.5-2.598-4.5L9.4 3.003zM12 8.25a.75.75 0 01.75.75v3.75a.75.75 0 01-1.5 0V9a.75.75 0 01.75-.75zm0 8.25a.75.75 0 100-1.5.75.75 0 000 1.5z" },
  info: { box: "0 0 20 20", d: "M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z" },
  error: { box: "0 0 20 20", d: "M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-5a.75.75 0 01.75.75v4.5a.75.75 0 01-1.5 0v-4.5A.75.75 0 0110 5zm0 10a1 1 0 100-2 1 1 0 000 2z" },
};

/**
 * Un toast nella pila compressa di sonner (mobile non la espande). `index` = toast più recenti
 * davanti a lui. Davanti: translateY 0, scala 1, altezza propria. Dietro: translateY 14*index,
 * scala 1 - 0.05*index, altezza del primo, contenuto a opacità 0; dal quarto in poi invisibile.
 * Transizioni transform/opacity/height 400ms ease; ingresso da translateY(-100%), uscita del
 * primo verso -100%, degli altri verso +40% (transform 500ms, opacity 200ms).
 */
function ToastView({ item, index, frontHeight, onHeight }: {
  item: Item; index: number; frontHeight: number; onHeight: (id: number, h: number) => void;
}) {
  const t = useTheme();
  const c = { ...S[t.scheme], description: t.scheme === "dark" ? "hsl(0, 0%, 91%)" : "#3f3f3f" };
  const colors = item.kind === "normal"
    ? { bg: c.normalBg, border: c.normalBorder, fg: c.normalText }
    : { bg: c[`${item.kind}Bg`], border: c[`${item.kind}Border`], fg: c[`${item.kind}Text`] };
  const [h, setH] = useState(0);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    if (!h) return;
    const frame = requestAnimationFrame(() => setMounted(true)); // primo frame da -100%, poi transizione
    return () => cancelAnimationFrame(frame);
  }, [h]);

  const front = index === 0;
  const y = !mounted ? -h : item.removed ? (front ? -h : h * 0.4) : S.stackGap * index;
  const scale = item.removed || front ? 1 : 1 - 0.05 * index;
  const opacity = !mounted || item.removed || index >= S.visibleToastsAmount ? 0 : 1;
  const height = !h ? undefined : front ? h : frontHeight;
  const backRemoved = item.removed && !front;

  // Swipe verso l'alto: oltre 45px o 0.11 px/ms esce con swipe-out-up 200ms ease-out.
  const swipeY = useSharedValue(0);
  const swipeOpacity = useSharedValue(1);
  const swipeStart = useSharedValue(0);
  const pan = Gesture.Pan()
    .enabled(front && !item.removed)
    .activeOffsetY([-4, 4])
    .onBegin(() => {
      swipeStart.value = Date.now();
    })
    .onUpdate((e) => {
      swipeY.value = Math.min(0, e.translationY);
    })
    .onEnd((e) => {
      const amount = Math.min(0, e.translationY);
      // velocità media dall'inizio del tocco, come sonner
      if (Math.abs(amount) >= S.swipeThreshold || Math.abs(amount) / (Date.now() - swipeStart.value) > 0.11) {
        const out = { duration: DURATION.slow, easing: EASING.cssOut };
        swipeY.value = withTiming(amount - h, out);
        swipeOpacity.value = withTiming(0, out, () => scheduleOnRN(remove, item.id, true));
      } else {
        swipeY.value = withTiming(0, { duration: DURATION.toast, easing: EASING.css });
      }
    });
  const swipe = useAnimatedStyle(() => ({ opacity: swipeOpacity.value, transform: [{ translateY: swipeY.value }] }));

  const icon = ICON[item.kind];
  return (
    <Animated.View
      pointerEvents={front && !item.removed ? "box-none" : "none"}
      style={{
        position: "absolute", top: 0, left: 0, right: 0, zIndex: S.visibleToastsAmount - index, height, opacity,
        transform: [{ translateY: y }, { scale }],
        transitionProperty: ["transform", "opacity", "height"],
        transitionDuration: backRemoved ? [DURATION.enter500, DURATION.slow, DURATION.toast] : DURATION.toast,
        transitionTimingFunction: CSS_EASING.css,
      }}
    >
      <GestureDetector gesture={pan}>
        <Animated.View
          accessibilityLiveRegion="polite"
          style={[
            {
              flexDirection: "row", alignItems: "center", gap: S.gap, padding: S.padding, borderRadius: S.radius,
              borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, boxShadow: S.shadow,
              height: height ?? undefined,
            },
            swipe,
          ]}
        >
          {/* Altezza propria = contenuto + padding 16*2 + bordo 1*2. */}
          <Animated.View
            onLayout={(e) => {
              if (h) return;
              const own = e.nativeEvent.layout.height + S.padding * 2 + 2;
              setH(own);
              onHeight(item.id, own);
            }}
            style={{
              flex: 1, flexDirection: "row", alignItems: "center", gap: S.gap, opacity: front ? 1 : 0,
              transitionProperty: "opacity", transitionDuration: DURATION.toast, transitionTimingFunction: CSS_EASING.css,
            }}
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
              {item.description ? (
                // [data-description]: 400, line-height 1.4; con richColors eredita il colore del tipo
                <Txt size={S.fontSize} style={{ color: item.kind === "normal" ? c.description : colors.fg, lineHeight: S.fontSize * 1.4 }}>
                  {item.description}
                </Txt>
              ) : null}
            </View>
            {item.action ? (
              // [data-button]: h24 px8 r4 12px 500, colori normal invertiti anche con richColors
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  item.action!.onClick();
                  remove(item.id);
                }}
                style={{
                  height: 24, paddingHorizontal: 8, borderRadius: 4, justifyContent: "center",
                  backgroundColor: c.normalText, marginLeft: "auto",
                }}
              >
                <Txt size={12} weight="medium" style={{ color: c.normalBg }}>{item.action.label}</Txt>
              </Pressable>
            ) : null}
          </Animated.View>
          <Pressable
            accessibilityRole="button" accessibilityLabel="Chiudi" hitSlop={12} onPress={() => remove(item.id)}
            style={{
              position: "absolute", left: -7, top: -7, width: 20, height: 20, borderRadius: 10, borderWidth: 1,
              borderColor: colors.border, backgroundColor: colors.bg, alignItems: "center", justifyContent: "center",
              opacity: front ? 1 : 0,
            }}
          >
            <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={colors.fg} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
              <Line x1="18" y1="6" x2="6" y2="18" />
              <Line x1="6" y1="6" x2="18" y2="18" />
            </Svg>
          </Pressable>
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

/**
 * Toaster: in alto al centro, 16dp dai bordi e sotto la barra di stato (offset mobile di sonner).
 * Montato una volta nel layout radice.
 */
export function ToastHost() {
  const insets = useSafeAreaInsets();
  const [list, setList] = useState(toasts);
  const [heights, setHeights] = useState<Record<number, number>>({});
  useEffect(() => {
    listeners.add(setList);
    return () => void listeners.delete(setList);
  }, []);
  if (!list.length) return null;
  const live = list.filter((x) => !x.removed);
  const frontHeight = heights[live[0]?.id ?? list[0]!.id] ?? 0;
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: "absolute", top: insets.top + S.mobileViewportOffset, left: S.mobileViewportOffset,
        right: S.mobileViewportOffset, height: frontHeight + S.stackGap * (S.visibleToastsAmount - 1),
        zIndex: tokens.zIndex.toast,
      }}
    >
      {list.map((item) => {
        // Chi esce resta nella sua posizione; gli altri contano solo i toast vivi davanti.
        const index = item.removed ? Math.max(0, list.indexOf(item) - list.slice(0, list.indexOf(item)).filter((x) => x.removed).length) : live.indexOf(item);
        return (
          <ToastView
            key={item.id} item={item} index={index} frontHeight={frontHeight}
            onHeight={(id, h) => setHeights((prev) => ({ ...prev, [id]: h }))}
          />
        );
      })}
    </View>
  );
}
