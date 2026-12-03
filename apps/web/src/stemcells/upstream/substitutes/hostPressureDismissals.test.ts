import { CALM_HOST_PRESSURE, EnvironmentId, type HostPressure } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { shownHostPressureKinds } from "./hostPressureDismissals";

const environmentId = EnvironmentId.make("mac");
const strained = (pressure: Partial<HostPressure>) => ({
  environmentId,
  pressure: { ...CALM_HOST_PRESSURE, ...pressure },
});

// Two notices for one low disk would say the same thing twice, and only ours offers a cleanup.
describe("T3's machine-load pill", () => {
  it("warns of memory and overload, and leaves low disk to Stemcells' notice", () => {
    const kinds = shownHostPressureKinds(
      [],
      strained({ memory: "severe", disk: "severe", cpu: "severe", io: "severe" }),
      0,
    );
    expect(kinds).toEqual(["memory", "cpu", "io"]);
  });

  it("has nothing to say for a machine only short on disk", () => {
    expect(shownHostPressureKinds([], strained({ disk: "severe" }), 0)).toEqual([]);
  });

  it("still honours what this device hid", () => {
    const hidden = [{ environmentId, kind: "memory" as const, since: null, until: 10 }];
    expect(shownHostPressureKinds(hidden, strained({ memory: "severe" }), 0)).toEqual([]);
    expect(shownHostPressureKinds(hidden, strained({ memory: "severe" }), 10)).toEqual(["memory"]);
  });
});
