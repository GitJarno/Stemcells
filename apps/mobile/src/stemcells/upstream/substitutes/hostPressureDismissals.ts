// Replaces `@t3tools/client-runtime/host-pressure-dismissals` (`substitutes.cjs`): T3's
// machine-load pill warns of memory and overload, never of low disk, which the home's disk cards
// own: they warn from the person's own figure and start a cleanup Cell (`disk/DiskPlate.tsx`).
import * as Upstream from "@t3tools/client-runtime/host-pressure-dismissals";

export * from "@t3tools/client-runtime/host-pressure-dismissals";

export const shownHostPressureKinds: typeof Upstream.shownHostPressureKinds = (...args) =>
  Upstream.shownHostPressureKinds(...args).filter((kind) => kind !== "disk");
