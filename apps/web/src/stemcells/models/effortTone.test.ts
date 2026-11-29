import { describe, expect, it } from "vite-plus/test";

import { EFFORT_RAMP, effortPosition, effortTone } from "./effortTone";

function hue(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(
    (start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255,
  );
  const max = Math.max(r!, g!, b!);
  const delta = max - Math.min(r!, g!, b!);
  if (delta === 0) return 0;
  const sector =
    max === r ? ((g! - b!) / delta) % 6 : max === g ? (b! - r!) / delta + 2 : (r! - g!) / delta + 4;
  return (sector * 60 + 360) % 360;
}

describe("effortTone", () => {
  it("runs from the coolest stop to the hottest, whatever it is handed", () => {
    expect(effortTone(0)).toBe(EFFORT_RAMP[0]);
    expect(effortTone(1)).toBe(EFFORT_RAMP.at(-1));
    expect(effortTone(-2)).toBe(EFFORT_RAMP[0]);
    expect(effortTone(7)).toBe(EFFORT_RAMP.at(-1));
    expect(effortTone(Number.NaN)).toBe(EFFORT_RAMP[0]);
  });

  it("lands on each stop at its place and blends between them", () => {
    EFFORT_RAMP.forEach((stop, index) => {
      expect(effortTone(index / (EFFORT_RAMP.length - 1))).toBe(stop);
    });
    expect(effortTone(0.125)).toBe("#5d6cf8");
  });

  it("never passes through teal, green or yellow", () => {
    for (let step = 0; step <= 200; step++) {
      const at = hue(effortTone(step / 200));
      expect(at < 30 || at > 200, `${effortTone(step / 200)} at ${step / 200}`).toBe(true);
    }
  });
});

describe("effortPosition", () => {
  it("spreads any number of levels over the whole scale", () => {
    expect([0, 1, 2, 3].map((index) => effortPosition(index, 4))).toEqual([0, 1 / 3, 2 / 3, 1]);
    expect([0, 1, 2, 3, 4].map((index) => effortPosition(index, 5))).toEqual([
      0, 0.25, 0.5, 0.75, 1,
    ]);
    expect(effortPosition(0, 1)).toBe(0);
    expect(effortPosition(9, 5)).toBe(1);
  });
});
