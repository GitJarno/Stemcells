import { describe, expect, it } from "vite-plus/test";

import { bodiesOf, settle } from "./bodies.ts";
import { type ExitName, exitOf } from "./exits.ts";
import { spineOf, SWIM, swimmerAt, swims } from "./swim.ts";
import { conditionsAt, moonAge } from "./world.ts";

describe("the grains' bodies", () => {
  it("a shock moves the grains and they come home again", () => {
    const b = bodiesOf(24, 16, 3);
    const touch = { pointer: null, shocks: [{ x: 12, y: 8, at: 0, strength: 1 }] };
    let moved = 0;
    for (let t = 0; t < 0.4; t += 1 / 60) {
      settle(b, touch, t, 1 / 60);
      for (let i = 0; i < b.n; i++) moved = Math.max(moved, Math.abs(b.body[i * 4]!));
    }
    expect(moved).toBeGreaterThan(0.2);
    let moving = true;
    for (let t = 0.4; t < 6 && moving; t += 1 / 60) moving = settle(b, touch, t, 1 / 60);
    expect(moving).toBe(false);
    for (let i = 0; i < b.n; i++) expect(Math.abs(b.body[i * 4]!)).toBeLessThan(0.01);
  });
});

describe("the ways out", () => {
  it.each<ExitName>(["gust", "wash", "updraft", "gather"])(
    "%s leaves no grain showing when it is over",
    (name) => {
      const b = bodiesOf(60, 30, 5);
      const exit = exitOf(name, { origin: [30, 15], target: [10, 40], tone: [0.2, 0.3, 0.9] });
      let sprites = exit.step(b, 0, 0);
      for (let age = 0; age <= exit.lasts; age += 1 / 120) sprites = exit.step(b, age, 1 / 120);
      for (let i = 0; i < b.n; i++) expect(b.body[i * 4 + 3]!).toBeLessThan(0.02);
      for (const sprite of sprites) expect(sprite.alpha).toBeLessThan(0.02);
    },
  );
});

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
});

describe("the weather", () => {
  it("knows the moon: full on 3 January 2026, new on the 18th", () => {
    expect(conditionsAt(new Date(Date.UTC(2026, 0, 3, 10))).moonLit).toBeGreaterThan(0.98);
    expect(conditionsAt(new Date(Date.UTC(2026, 0, 18, 20))).moonLit).toBeLessThan(0.02);
    expect(moonAge(Date.UTC(2026, 0, 3, 10))).toBeCloseTo(0.5, 1);
  });

  it("frosts in midwinter and not in midsummer, turned round in the south", () => {
    expect(conditionsAt(new Date(2026, 0, 5, 12)).frost).toBe(1);
    expect(conditionsAt(new Date(2026, 6, 5, 12)).frost).toBe(0);
    expect(conditionsAt(new Date(2026, 6, 5, 12), true).frost).toBe(1);
  });
});
