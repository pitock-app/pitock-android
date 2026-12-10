import { useEffect, useState } from "react";
import { Easing, cubicBezier, type CSSAnimationKeyframes, type CSSTransitionProperties } from "react-native-reanimated";
import { tokens } from "./tokens";

/**
 * Movimento della web tradotto 1:1. La web usa solo CSS (Tailwind, tw-animate-css, sonner):
 * niente framer-motion, quindi niente spring. Si usano le animazioni e transizioni CSS di
 * Reanimated 4 (stessi keyframes, durate, delay, fill-mode e cubic-bezier) e, per i worklet,
 * `Easing.bezier` con gli stessi parametri.
 */
const [d0, d1, d2, d3] = tokens.ease.DEFAULT;
export const BEZIER = {
  /** Transizioni Tailwind (`transition`, `transition-colors`, `transition-all`). */
  standard: [d0, d1, d2, d3],
  /** `ease` CSS: default di tw-animate-css (animate-in/out) e di `transition: … ease`. */
  css: [0.25, 0.1, 0.25, 1],
  /** `ease-out` CSS (non quello di Tailwind): uscita a swipe dei toast sonner. */
  cssOut: [0, 0, 0.58, 1],
  /** animate-pulse. */
  pulse: [0.4, 0, 0.6, 1],
  /** .dash-bar, .dash-gauge, land-rise. */
  dash: [0.2, 0.8, 0.2, 1],
  /** PeriodPicker: slider e pillola. */
  period: [0.32, 0.72, 0, 1],
} as const satisfies Record<string, readonly [number, number, number, number]>;

type Curve = keyof typeof BEZIER;
/** Easing per withTiming. */
export const EASING = Object.fromEntries(
  Object.entries(BEZIER).map(([k, [a, b, c, d]]) => [k, Easing.bezier(a, b, c, d)]),
) as Record<Curve, ReturnType<typeof Easing.bezier>>;
/** Easing per le proprietà CSS di Reanimated (`animationTimingFunction`, `transitionTimingFunction`). */
export const CSS_EASING = Object.fromEntries(
  Object.entries(BEZIER).map(([k, [a, b, c, d]]) => [k, cubicBezier(a, b, c, d)]),
) as Record<Curve, ReturnType<typeof cubicBezier>>;

/** Durate in ms, tutte presenti nella web (vedi `tokens.timesSeen`). */
export const DURATION = {
  /** Dialog, AlertDialog, menu, overlay: `duration-100`. */
  popup: 100,
  /** Default Tailwind `transition`. */
  base: 150,
  /** sankey stroke-opacity, .dash-pill transform/box-shadow. */
  slow: 200,
  /** PeriodPicker colori. */
  colors300: 300,
  /** Toast sonner: ingresso, uscita, impilamento. */
  toast: 400,
  /** Tooltip recharts: `transform 400ms ease` mentre è attivo. */
  tooltip: 400,
  /** KpiCards hero e highlights, PeriodPicker slider. */
  enter500: 500,
  /** DashboardSection, .dash-bar. */
  enter700: 700,
  /** AnimatedNumber (useCountUp): 1 - (1 - p)^3. */
  count: 900,
  /** .dash-gauge, animate-spin. */
  s1000: 1000,
  /** animate-pulse. */
  pulse: 2000,
  /** Barre di recharts: animationDuration 400. */
  chartBar: 400,
  /** Linea e torta di recharts: animationDuration 1500. */
  chart: 1500,
} as const;

/** Torta di recharts: animationBegin 400ms. */
export const CHART_PIE_BEGIN = 400;

/** Delay tra elementi in sequenza: Highlights `i * 70ms`. */
export const STAGGER = 70;
export const stagger = (index: number, step: number = STAGGER) => index * step;

type Enter = {
  duration?: number;
  delay?: number;
  /** fade-in (da opacità 0). */
  fade?: boolean;
  /** slide-in-from-bottom-N = N*4 dp positivo; from-top negativo. */
  y?: number;
  /** slide-in-from-left-N = -N*4; from-right positivo. */
  x?: number;
  /** zoom-in-95 = 0.95. */
  scale?: number;
  /** fill-mode-both per gli elementi con delay. */
  fill?: "none" | "both";
  easing?: Curve;
};

const frame = (fade: boolean, x: number, y: number, scale: number) => ({
  opacity: fade ? 0 : 1,
  transform: [{ translateX: x }, { translateY: y }, { scale }],
});
const REST = frame(false, 0, 0, 1);

/** `animate-in` di tw-animate-css: keyframe `enter` dal valore iniziale allo stato naturale. */
export function animateIn({ duration = DURATION.base, delay = 0, fade = true, x = 0, y = 0, scale = 1, fill = "none", easing = "css" }: Enter = {}) {
  return {
    animationName: { from: frame(fade, x, y, scale), to: REST } as CSSAnimationKeyframes,
    animationDuration: duration,
    animationDelay: delay,
    animationFillMode: fill,
    animationTimingFunction: CSS_EASING[easing],
  };
}

/** `animate-out`: keyframe `exit` verso il valore finale; resta lì (forwards) finché non si smonta. */
export function animateOut({ duration = DURATION.base, delay = 0, fade = true, x = 0, y = 0, scale = 1, easing = "css" }: Enter = {}) {
  return {
    animationName: { from: REST, to: frame(fade, x, y, scale) } as CSSAnimationKeyframes,
    animationDuration: duration,
    animationDelay: delay,
    animationFillMode: "forwards" as const,
    animationTimingFunction: CSS_EASING[easing],
  };
}

/** animate-pulse (Skeleton, "Sto controllando…"). */
export const PULSE = {
  animationName: { "0%": { opacity: 1 }, "50%": { opacity: tokens.opacity.pulse }, "100%": { opacity: 1 } } as CSSAnimationKeyframes,
  animationDuration: DURATION.pulse,
  animationTimingFunction: CSS_EASING.pulse,
  animationIterationCount: "infinite" as const,
};

/** animate-spin (Loader2). */
export const SPIN = {
  animationName: { from: { transform: [{ rotate: "0deg" }] }, to: { transform: [{ rotate: "360deg" }] } } as CSSAnimationKeyframes,
  animationDuration: DURATION.s1000,
  animationTimingFunction: "linear" as const,
  animationIterationCount: "infinite" as const,
};

/** `transition-colors` e `transition-all` di Tailwind (150ms, cubic-bezier(0.4,0,0.2,1)). */
export const TRANSITION: Record<"colors" | "all", CSSTransitionProperties> = {
  colors: {
    transitionProperty: ["backgroundColor", "borderColor"], // "color" va su Animated.Text
    transitionDuration: DURATION.base,
    transitionTimingFunction: CSS_EASING.standard,
  },
  all: {
    transitionProperty: "all",
    transitionDuration: DURATION.base,
    transitionTimingFunction: CSS_EASING.standard,
  },
};

/** Popup della web (Dialog, AlertDialog, Menu): fade + zoom 95%, 100ms, ease. */
export const POPUP_IN = animateIn({ duration: DURATION.popup, scale: 0.95 });
export const POPUP_OUT = animateOut({ duration: DURATION.popup, scale: 0.95 });
export const OVERLAY_IN = animateIn({ duration: DURATION.popup });
export const OVERLAY_OUT = animateOut({ duration: DURATION.popup });

/**
 * Tiene montato un elemento finché l'animazione di uscita non è finita, come
 * `data-closed:animate-out` di base-ui. `closing` serve per scegliere l'animazione.
 */
export function usePresence(open: boolean, exitMs: number = DURATION.popup) {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) return setMounted(true);
    const timer = setTimeout(() => setMounted(false), exitMs);
    return () => clearTimeout(timer);
  }, [open, exitMs]);
  return { mounted: mounted || open, closing: !open };
}
