// Replaces `@t3tools/client-runtime/host-pressure-dismissals` (`plugin.ts`): T3's machine-load
// pill warns of memory and overload, never of low disk, which Stemcells' own notice owns: it warns
// from the person's own figure and starts a cleanup Cell (`seams.md`, Disk on every machine).
import * as Upstream from "@t3tools/client-runtime/host-pressure-dismissals";

export * from "@t3tools/client-runtime/host-pressure-dismissals";

export const shownHostPressureKinds: typeof Upstream.shownHostPressureKinds = (...args) =>
  Upstream.shownHostPressureKinds(...args).filter((kind) => kind !== "disk");
