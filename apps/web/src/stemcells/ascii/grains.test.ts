import { describe, expect, it } from "vite-plus/test";

import { arrivalOf, type ExitName, exitOf } from "./exits.ts";
import { bodiesOf, settle } from "./grains.ts";

describe("the grains' bodies", () => {
  it("a shock moves the grains and they come home again", () => {
    const b = bodiesOf(24, 16, 3);
    const touch = { shocks: [{ x: 12, y: 8, at: 0, strength: 1 }] };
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
  it.each<ExitName>(["wash", "updraft"])("%s leaves no grain showing when it is over", (name) => {
    // Cells as type has them: taller than wide.
    const b = bodiesOf(60, 30, 5, 1.4, 2.8);
    const exit = exitOf(name, { origin: [30, 60], far: Math.hypot(54, 60) });
    for (let age = 0; age <= exit.lasts; age += 1 / 120) exit.step(b, age, 1 / 120);
    for (let i = 0; i < b.n; i++) expect(b.body[i * 4 + 3]!).toBeLessThan(0.02);
  });

  it.each<ExitName>(["wash", "updraft"])(
    "%s crosses a wide pane as soon as a phone's scene",
    (name) => {
      const phone = exitOf(name, { origin: [60, 30], far: 70 });
      const pane = exitOf(name, { origin: [170, 60], far: 400 });
      expect(pane.crossed).toBeLessThanOrEqual(0.81);
      expect(pane.lasts - pane.crossed).toBeCloseTo(phone.lasts - phone.crossed);
    },
  );

  it.each<ExitName>(["wash", "updraft"])(
    "%s brings a scene in from its heart, every grain whole and at home at the end",
    (name) => {
      const b = bodiesOf(60, 30, 5, 1.4, 2.8);
      const arrival = arrivalOf(name, { origin: [30, 60], far: Math.hypot(54, 60) });
      const shown = () => {
        let n = 0;
        for (let i = 0; i < b.n; i++) if (b.body[i * 4 + 3]! > 0.5) n++;
        return n;
      };
      arrival.step(b, 0, 1 / 120);
      expect(shown()).toBeLessThan(b.n * 0.05);
      let before = 0;
      for (let age = 0; age <= arrival.lasts; age += 1 / 120) {
        arrival.step(b, age, 1 / 120);
        // It only ever fills in.
        expect(shown()).toBeGreaterThanOrEqual(before);
        before = shown();
      }
      for (let i = 0; i < b.n; i++) {
        expect(b.body[i * 4 + 3]!).toBeGreaterThan(0.99);
        expect(Math.hypot(b.body[i * 4]!, b.body[i * 4 + 1]!)).toBeLessThan(0.02);
      }
    },
  );
});
