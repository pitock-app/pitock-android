import MaskedViewClass from "@react-native-masked-view/masked-view";
import type { ComponentProps, ComponentType, ReactElement, ReactNode } from "react";
import { View } from "react-native";
import { Txt } from "./components";

// I tipi di masked-view 0.3 sono per le classi di @types/react 18.
const MaskedView = MaskedViewClass as unknown as ComponentType<{ maskElement: ReactElement; children: ReactNode }>;

/**
 * `background: <gradiente>; background-clip: text; color: transparent` della web: il testo fa
 * da maschera a una View con `backgroundImage` (gradiente CSS nativo di RN). Il testo sotto è
 * invisibile e serve solo a dare le misure.
 * Es. `.dash-hero-total`: `linear-gradient(100deg, ${t.foreground} 30%, ${mixOklab(t.brand, t.foreground, 0.85)})`.
 */
export function GradientText({ gradient, ...props }: ComponentProps<typeof Txt> & { gradient: string }) {
  return (
    <MaskedView maskElement={<Txt {...props} />}>
      <View style={{ backgroundImage: gradient }}>
        <Txt {...props} style={[props.style, { opacity: 0 }]} />
      </View>
    </MaskedView>
  );
}
