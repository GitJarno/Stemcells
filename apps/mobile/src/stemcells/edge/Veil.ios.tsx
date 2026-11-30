// An edge of the screen where content scrolls under the header or the composer: the page blurs,
// heaviest at the screen's edge and clear by the chrome's inner side, with nothing painted over
// it (`modules/stemcells-edge`). It covers what a scrim with the same props would; an app built
// before the blur gets that scrim.

import { requireNativeView, requireOptionalNativeModule } from "expo";
import type { ComponentProps } from "react";
import type { ViewProps } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";

import { Scrim } from "./Scrim";

function resolveNativeVeil() {
  try {
    const module = requireOptionalNativeModule<{
      readonly ViewPrototypes?: { readonly StemcellsEdge_Veil?: unknown };
    }>("StemcellsEdge");
    if (!module?.ViewPrototypes?.StemcellsEdge_Veil) return null;
    return requireNativeView<
      ViewProps & { readonly edge: "top" | "bottom"; readonly followsBar?: boolean }
    >("StemcellsEdge", "Veil");
  } catch {
    return null;
  }
}

const NativeVeil = resolveNativeVeil();
const MovingVeil = NativeVeil === null ? null : Animated.createAnimatedComponent(NativeVeil);
/** As long as the row it rises with takes to slide away (`chat/CellTitle.tsx`). */
const LIFT_MS = 250;

export function Veil(
  props: ComponentProps<typeof Scrim> & {
    /** A top veil under a native bar rises and returns with it as iOS minimizes the bar. */
    readonly followsBar?: boolean;
    /** How far it has risen out of the way of a row that slid away. */
    readonly lift?: number;
  },
) {
  const reduced = useReducedMotion();
  if (MovingVeil === null) return <Scrim {...props} />;
  const beyond = props.beyond ?? 0;
  const far = props.edge === "top" ? "bottom" : "top";
  return (
    <MovingVeil
      edge={props.edge}
      followsBar={props.followsBar}
      pointerEvents="none"
      style={{
        position: "absolute",
        left: -(props.sides?.left ?? 0),
        right: -(props.sides?.right ?? 0),
        [props.edge]: -beyond,
        ...(props.solid === undefined
          ? { [far]: -(props.over ?? 0) }
          : { height: beyond + props.solid + props.fade }),
        transform: [{ translateY: -(props.lift ?? 0) }],
        transitionProperty: "transform",
        transitionDuration: reduced ? 0 : LIFT_MS,
      }}
    />
  );
}
