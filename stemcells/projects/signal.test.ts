import { describe, expect, it } from "vite-plus/test";

import { projectSignal } from "./signal.ts";

const HOUR = 3_600_000;
const NOW = Date.parse("2026-12-03T12:00:00.000Z");
const hoursAgo = (atMs: number) => `${Math.floor((NOW - atMs) / HOUR)}h`;

describe("a project's row where a new Cell's project is chosen", () => {
  it("says nothing for a project never used", () => {
    expect(projectSignal([], hoursAgo)).toBeNull();
  });

  it("says when its latest Cell was used, its asleep ones too", () => {
    const cells = [
      { usedAt: NOW - 5 * HOUR, awake: false },
      { usedAt: NOW - 3 * HOUR, awake: false },
      { usedAt: null, awake: false },
    ];
    expect(projectSignal(cells, hoursAgo)).toBe("3h");
  });

  it("counts its active Cells before the time", () => {
    const cells = [
      { usedAt: NOW - 3 * HOUR, awake: true },
      { usedAt: NOW - 1 * HOUR, awake: true },
      { usedAt: NOW - 9 * HOUR, awake: false },
    ];
    expect(projectSignal(cells, hoursAgo)).toBe("2 active · 1h");
  });

  it("counts an active Cell whose chat has no time", () => {
    expect(projectSignal([{ usedAt: null, awake: true }], hoursAgo)).toBe("1 active");
  });
});
