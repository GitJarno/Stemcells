import { describe, expect, it } from "vite-plus/test";

import type { MachineBattery } from "../battery/marks";
import { inListOrder, machineLine, usedShare, worstPressure } from "./rows";

const battery = (patch: Partial<MachineBattery> = {}): MachineBattery => ({
  environmentId: "a",
  label: "Laptop",
  percent: 41,
  power: "battery",
  sampledAt: 0,
  heardAt: 0,
  away: false,
  ...patch,
});

describe("the dot on the Machines face", () => {
  it("is the most pressing of the machines' disks, and none while all have room", () => {
    expect(worstPressure([])).toBeNull();
    expect(worstPressure(["calm", "calm"])).toBeNull();
    expect(worstPressure(["calm", "soon"])).toBe("soon");
    expect(worstPressure(["soon", "now", "calm"])).toBe("now");
  });
});

describe("a machine's line in the list", () => {
  it("says its charge, and of a quiet one how long ago it was heard", () => {
    expect(machineLine(battery(), "connected", 0)).toBe("41%");
    expect(machineLine(battery({ away: true }), "offline", 4 * 60_000)).toBe(
      "41%, heard 4 min ago",
    );
  });

  it("with no charge heard: nothing while in reach, else that it isn't", () => {
    expect(machineLine(undefined, "connected", 0)).toBe("");
    expect(machineLine(undefined, "connecting", 0)).toBe("Connecting…");
    expect(machineLine(undefined, "offline", 0)).toBe("Not connected");
  });
});

describe("a drive's bar", () => {
  it("fills to what is used, and stays inside its track", () => {
    expect(usedShare({ total: 500e9, free: 125e9 })).toBe(0.75);
    expect(usedShare({ total: 0, free: 0 })).toBe(0);
    expect(usedShare({ total: 100, free: 140 })).toBe(0);
  });
});

describe("the list's order", () => {
  it("leads with the face's machine, then the ones heard, then the ones out of reach", () => {
    const machines = ["a", "b", "c", "d"].map((id) => ({ id }));
    const heard = (id: string) => id === "b" || id === "d";
    expect(inListOrder(machines, "d", heard).map((machine) => machine.id)).toEqual([
      "d",
      "b",
      "a",
      "c",
    ]);
    expect(inListOrder(machines, null, heard).map((machine) => machine.id)).toEqual([
      "b",
      "d",
      "a",
      "c",
    ]);
  });
});
