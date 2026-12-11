import { BlurTargetView, BlurView } from "expo-blur";
import { createRef, useEffect, useState, type ComponentRef, type ReactNode, type RefObject } from "react";
import { PixelRatio, StyleSheet, type View } from "react-native";

type Target = RefObject<ComponentRef<typeof View> | null>;

/**
 * `backdrop-filter: blur()` con expo-blur (Dimezis BlurView su Android 12+). Il BlurView sfoca
 * un `BlurTargetView` che non deve contenerlo, quindi i bersagli sono due livelli:
 * - `rootBlurTarget`: tutta la navigazione (layout radice), per i popup in Modal;
 * - `sceneBlurTarget(routeKey)`: il contenuto di ogni scena delle tab, per header e bottom nav.
 */
export const rootBlurTarget: Target = createRef();
const scenes = new Map<string, Target>();
export function sceneBlurTarget(routeKey: string): Target {
  let ref = scenes.get(routeKey);
  if (!ref) scenes.set(routeKey, (ref = createRef()));
  return ref;
}

export const BlurTarget = ({ target, children }: { target: Target; children: ReactNode }) => (
  <BlurTargetView ref={target} style={{ flex: 1 }}>{children}</BlurTargetView>
);

/**
 * Raggio CSS (deviazione standard in px CSS) -> raggio da passare a Dimezis BlurView, in px fisici
 * (Skia: sigma = 0.57735 * raggio + 0.5). BlurView 3.1 (RenderNodeBlurController.applyBlur)
 * moltiplica il raggio per lo scaleFactor di default, 4: va diviso qui.
 */
const DIMEZIS_SCALE_FACTOR = 4;
export const blurRadiusPx = (cssPx: number) =>
  Math.max(0, (cssPx * PixelRatio.get() - 0.5) / 0.57735 / DIMEZIS_SCALE_FACTOR);

/**
 * Strato di sfocatura a tutto riquadro, da mettere sotto il fondo semitrasparente
 * (es. bg-background/80). Le tinte di expo-blur aggiungono un velo proporzionale a
 * `intensity / 100`: con intensity 0.01 il velo è 0 e il raggio si ottiene dividendo per
 * `blurReductionFactor`.
 */
export function Backdrop({ target, blur }: { target: Target; blur: number }) {
  const intensity = 0.01;
  // BlurView legge il ref del bersaglio solo al mount: si aspetta il commit in cui il bersaglio
  // (montato nello stesso passaggio, es. la scena sotto l'header) ha già il suo ref.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready) return null;
  return (
    <BlurView
      blurTarget={target}
      blurMethod="dimezisBlurViewSdk31Plus"
      intensity={intensity}
      blurReductionFactor={intensity / blurRadiusPx(blur)}
      tint="default"
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    />
  );
}
