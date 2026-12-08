import { useVerticalBarEdge } from "../upstream/verticalBar";
import { TabMotion } from "./TabMotion";
import { useSerialTabPrewarm } from "./tabPrewarm";

export { TabMotion };

/** Full serial off-screen warming of secondary tabs whenever a vertical side rail is shown. */
export function useRailTabWarmSlots(input: {
  readonly availableSlots: readonly string[];
  readonly activeSlot: string;
  readonly mountedSlots: ReadonlySet<string>;
}): { readonly enabled: boolean; readonly slots: ReadonlySet<string> } {
  const enabled = useVerticalBarEdge() !== "none";
  const slots = useSerialTabPrewarm({
    enabled,
    availableSlots: input.availableSlots,
    activeSlot: input.activeSlot,
    mountedSlots: input.mountedSlots,
  });
  return { enabled, slots };
}
