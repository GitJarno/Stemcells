// Native 120 fps directional vertical tab transition host (`modules/stemcells-edge`).
// Degrades to null on an older binary that predates `TabMotion`.

import { requireNativeView, requireOptionalNativeModule } from "expo";
import type { ColorValue, ViewProps } from "react-native";
import { useResolveClassNames } from "uniwind";

function resolveNativeTabMotion() {
  try {
    const module = requireOptionalNativeModule<{
      readonly ViewPrototypes?: { readonly StemcellsEdge_TabMotion?: unknown };
    }>("StemcellsEdge");
    if (!module?.ViewPrototypes?.StemcellsEdge_TabMotion) return null;
    return requireNativeView<
      ViewProps & {
        readonly selectedSlot: string;
        readonly readySlots: readonly string[];
        readonly backdropColor?: ColorValue;
      }
    >("StemcellsEdge", "TabMotion");
  } catch {
    return null;
  }
}

const NativeTabMotion = resolveNativeTabMotion();

export function TabMotion(props: {
  readonly selectedSlot: string;
  readonly readySlots: readonly string[];
}) {
  const ground = useResolveClassNames("bg-screen").backgroundColor;
  if (NativeTabMotion === null) return null;
  return (
    <NativeTabMotion
      selectedSlot={props.selectedSlot}
      readySlots={props.readySlots}
      backdropColor={ground}
      pointerEvents="none"
      style={{ position: "absolute", width: 0, height: 0 }}
    />
  );
}
