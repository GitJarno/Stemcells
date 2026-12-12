import { describe, expect, it } from "vite-plus/test";

import { pondOf } from "./motion.ts";
import { spineOf, startles, SWIM, swimmerAt, swims } from "./swim.ts";

describe("a koi called across the pond", () => {
  const LEN = 30,
    STEP = 1 / 120;

  it("swims there: it never jumps, it turns no harder than a koi can, and it arrives", () => {
    const koi = swimmerAt(20, 20, 0, LEN);
    // Called to a spot behind it and far off.
    const spot = [-70, 45] as const;
    let nearest = Infinity;
    for (let t = 0; t < 6; t += STEP) {
      const [x, y, heading] = [koi.x, koi.y, koi.heading];
      swims(koi, spot, 1, LEN, STEP);
      expect(Math.hypot(koi.x - x, koi.y - y)).toBeLessThanOrEqual(LEN * SWIM.dart * STEP + 1e-9);
      expect(Math.abs(koi.heading - heading)).toBeLessThanOrEqual(SWIM.turn * 1.8 * STEP + 1e-9);
      nearest = Math.min(nearest, Math.hypot(koi.x - spot[0], koi.y - spot[1]));
    }
    expect(nearest).toBeLessThan(LEN * 0.3);
  });

  it("turns along the bank when a finger calls it past the water", () => {
    const pond = pondOf({ cols: 80, rows: 42, aspect: 2 }, 7);
    const { cx, cy, rx, ry, len } = pond;
    const koi = swimmerAt(cx, cy, 0, len);
    let farthest = 0;
    for (let t = 0; t < 8; t += STEP) {
      swims(koi, [t < 4 ? pond.W : 0, 0], 1, len, STEP, pond);
      farthest = Math.max(farthest, Math.hypot((koi.x - cx) / rx, (koi.y - cy) / ry));
    }
    expect(farthest).toBeGreaterThan(0.8);
    expect(farthest).toBeLessThan(1);
  });

  it("its body lies along the water it swam, a fixed length from head to tail", () => {
    const koi = swimmerAt(0, 0, 0, LEN);
    for (let t = 0; t < 3; t += STEP) swims(koi, [40, 60], 1, LEN, STEP);
    const spine = spineOf(koi, LEN, 0, 19);
    expect(spine).toHaveLength(19);
    expect(spine[0]).toEqual([koi.x, koi.y]);
    for (let k = 1; k < spine.length; k++) {
      const [a, b] = [spine[k - 1]!, spine[k]!];
      expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeCloseTo(LEN / 18, 1);
    }
  });

  it("darts away from what falls right by it, then comes back to where it is called", () => {
    const koi = swimmerAt(0, 0, 0, LEN);
    const fell = [6, 0] as const;
    startles(koi, fell, LEN);
    let farthest = 0;
    for (let t = 0; t < 0.6; t += STEP) {
      swims(koi, fell, 1, LEN, STEP);
      farthest = Math.max(farthest, Math.hypot(koi.x - fell[0], koi.y - fell[1]));
    }
    expect(farthest).toBeGreaterThan(LEN * 0.5);
    let nearest = Infinity;
    for (let t = 0; t < 6; t += STEP) {
      swims(koi, fell, 1, LEN, STEP);
      nearest = Math.min(nearest, Math.hypot(koi.x - fell[0], koi.y - fell[1]));
    }
    expect(nearest).toBeLessThan(LEN * 0.3);
  });
});
