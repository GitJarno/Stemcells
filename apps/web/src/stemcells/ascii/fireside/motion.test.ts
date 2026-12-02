import { describe, expect, it } from "vite-plus/test";

import { CLOCK_START } from "../protocol.ts";
import {
  CAUGHT,
  fireFrame,
  firesideOf,
  isSky,
  levelAt,
  MAX_PAST,
  NO_EVENTS,
  pokes,
  pours,
  sends,
  SETTLED,
  TONE,
  wishes,
  writes,
} from "./motion.ts";

const STAGE = { cols: 92, rows: 23, aspect: 2.03 };
const VISIT = { seed: 7, past: 0 };
const at = (s: number) => CLOCK_START + s;
const F = firesideOf(STAGE);

describe("the fireside's motion", () => {
  it("draws the same moment the same way", () => {
    expect(fireFrame(at(12.3), STAGE, NO_EVENTS, VISIT)).toEqual(
      fireFrame(at(12.3), STAGE, NO_EVENTS, VISIT),
    );
  });

  it("burns on its own breath, never coming round the same", () => {
    const levels = Array.from({ length: 40 }, (_, k) => levelAt(7, NO_EVENTS, at(k * 1.7)));
    expect(new Set(levels.map((l) => l.toFixed(4))).size).toBe(levels.length);
    for (const l of levels) {
      expect(l).toBeGreaterThan(0.8);
      expect(l).toBeLessThan(1.4);
    }
  });

  it("burns higher while the person writes, and flares when poked", () => {
    const t = at(20);
    const idle = levelAt(7, NO_EVENTS, t);
    expect(levelAt(7, writes(NO_EVENTS, at(19), true), t)).toBeGreaterThan(idle + 0.05);
    expect(levelAt(7, pokes(NO_EVENTS, at(19.9), false), t)).toBeGreaterThan(idle + 0.15);
  });

  it("turns Aski's eyes from the fire to the person as they write", () => {
    const idle = fireFrame(at(30), STAGE, NO_EVENTS, VISIT).aski.eyes[0]!;
    const listening = fireFrame(at(30), STAGE, writes(NO_EVENTS, at(29), true), VISIT).aski
      .eyes[0]!;
    // The fire is to its left: looking at the person, its eyes come right.
    expect(listening[0]).toBeGreaterThan(idle[0] + 0.5);
  });

  it("sends words up as sparks while the scene lets go, and into one star", () => {
    const e = sends(writes(NO_EVENTS, at(9), true), at(10), "what should I cook tonight");
    // The fire has caught them and its heat is crossing the scene (`exits.ts`, updraft).
    const shown = fireFrame(at(10 + CAUGHT + 0.5), STAGE, e, VISIT).marks;
    // Most of the words' letters are bright sparks high over the fire, inside the stage (the fire's
    // own sparks are lower).
    const sparks = shown.filter((m) => m.ch === "*" && m.y < F.fire[1] - F.flame * 1.1);
    expect(sparks.length).toBeGreaterThan(8);
    for (const m of sparks) {
      expect(m.x).toBeGreaterThanOrEqual(0);
      expect(m.x).toBeLessThan(STAGE.cols);
      expect(m.y).toBeGreaterThan(0);
    }
    // Settled, they are one warm star in the sky, and it stays.
    const after = fireFrame(at(10 + SETTLED + 1), STAGE, e, VISIT).marks;
    const stars = after.filter((m) => m.tone === TONE.warm);
    expect(stars).toHaveLength(1);
    expect(isSky(F, stars[0]!.x, stars[0]!.y)).toBe(true);
  });

  it("keeps a star for each chat before, in the same place every visit", () => {
    const warm = (seed: number, t: number) =>
      fireFrame(at(t), STAGE, NO_EVENTS, { seed, past: 5 })
        .marks.filter((m) => m.tone === TONE.warm)
        .map((m) => [m.x, m.y]);
    expect(warm(7, 3)).toHaveLength(5);
    expect(warm(7, 3)).toEqual(warm(1234, 40));
    for (const [x, y] of warm(7, 3)) expect(isSky(F, x!, y!)).toBe(true);
    const many = fireFrame(at(3), STAGE, NO_EVENTS, { seed: 7, past: 500 }).marks;
    expect(many.filter((m) => m.tone === TONE.warm)).toHaveLength(MAX_PAST);
  });

  it("this chat's star is the one it will have on the next visit", () => {
    const e = sends(NO_EVENTS, at(10), "a question");
    const now = fireFrame(at(10 + SETTLED + 1), STAGE, e, { seed: 7, past: 3 }).marks.filter(
      (m) => m.tone === TONE.warm,
    );
    const next = fireFrame(at(3), STAGE, NO_EVENTS, { seed: 99, past: 4 }).marks.filter(
      (m) => m.tone === TONE.warm,
    );
    expect(now.map((m) => [m.x, m.y]).toSorted()).toEqual(next.map((m) => [m.x, m.y]).toSorted());
  });
  it("lets a star fall for a wish, across the sky and gone", () => {
    const stars = (s: number, e = NO_EVENTS) =>
      fireFrame(at(s), STAGE, e, VISIT).marks.filter((m) => m.tone === TONE.star);
    // A moment with no star of the night's own falling.
    const quiet = [40, 41, 42, 43, 44, 45].find(
      (s) => stars(s).length === 0 && stars(s + 0.5).length === 0 && stars(s + 2).length === 0,
    )!;
    const e = wishes(NO_EVENTS, at(quiet));
    const falling = stars(quiet + 0.35, e);
    expect(falling.length).toBeGreaterThan(1);
    for (const m of falling) expect(isSky(F, m.x, m.y)).toBe(true);
    expect(stars(quiet + 2, e)).toEqual([]);
  });

  it("sets one mug on the empty seat, and keeps it there", () => {
    const mug = (e: typeof NO_EVENTS, s: number) =>
      fireFrame(at(s), STAGE, e, VISIT)
        .marks.filter((m) => "[_]".includes(m.ch) && m.tone === TONE.ink && m.ink > 0.8)
        .map((m) => m.ch)
        .join("");
    expect(mug(NO_EVENTS, 30)).toBe("");
    const e = pours(NO_EVENTS, at(10));
    expect(pours(e, at(20))).toBe(e);
    expect(mug(e, 30)).toBe("[_]");
    expect(mug(e, 300)).toBe("[_]");
  });
});
