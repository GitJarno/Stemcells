import { describe, expect, it } from "vite-plus/test";

import { bodiesOf, settle } from "./bodies.ts";
import { type ExitName, exitOf } from "./exits.ts";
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
