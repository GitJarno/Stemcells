import { describe, expect, it } from "vite-plus/test";

import { CLOCK_START } from "../protocol.ts";
import {
  boatAt,
  dropsPebble,
  holds,
  NO_EVENTS,
  type PondEvents,
  pondFrame,
  pondOf,
  rains,
  sails,
  SEND,
  sends,
  skips,
  TONE,
  types,
  writes,
} from "./motion.ts";

const STAGE = { cols: 92, rows: 24, aspect: 2.03 };
const DAY = { seed: 7, hour: 14 };
const at = (s: number) => CLOCK_START + s;
const head = (t: number, e: PondEvents = NO_EVENTS, visit = DAY) =>
  pondFrame(t, STAGE, e, visit).aski.spine[0]!;
const apart = (a: readonly number[], b: readonly number[]) =>
  Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!);

describe("the koi pond's motion", () => {
  it("draws the same moment the same way", () => {
    expect(pondFrame(at(12.3), STAGE, NO_EVENTS, DAY)).toEqual(
      pondFrame(at(12.3), STAGE, NO_EVENTS, DAY),
    );
  });

  it("is never a loop: Aski's swim doesn't come back to where it was on any beat", () => {
    // A path that wanders crosses itself now and then; a loop is back where it was every time.
    for (const period of [5, 8, 11, 12, 17, 34]) {
      let same = 0,
        all = 0;
      for (let s = 0; s < 120; s += 1.5, all++)
        if (apart(head(at(s)), head(at(s + period))) < 1.5) same++;
      expect(same / all, `a ${period} s beat`).toBeLessThan(0.2);
    }
  });

  it("keeps Aski in the pond, and swims at a changing pace", () => {
    const P = pondOf(STAGE, DAY.seed);
    const speeds: number[] = [];
    for (let s = 0; s < 240; s += 0.5) {
      const [x, y] = head(at(s));
      expect(Math.hypot((x - P.cx) / P.rx, (y - P.cy) / P.ry)).toBeLessThan(0.95);
      speeds.push(apart(head(at(s)), head(at(s + 0.1))) / 0.1);
    }
    expect(Math.max(...speeds)).toBeGreaterThan(Math.min(...speeds) * 3);
  });

  it("lies along a smooth curve, never folded, on a wide pond or a narrow one", () => {
    for (const stage of [
      STAGE,
      { cols: 131, rows: 23, aspect: 2.02 },
      { cols: 88, rows: 28, aspect: 2.02 },
    ])
      for (let seed = 1; seed <= 4; seed++)
        for (let s = 0; s < 120; s += 0.73) {
          const S = pondFrame(at(s), stage, NO_EVENTS, { seed, hour: 14 }).aski.spine;
          for (let k = 1; k < S.length - 1; k++) {
            const a = Math.atan2(S[k]![1] - S[k - 1]![1], S[k]![0] - S[k - 1]![0]);
            const b = Math.atan2(S[k + 1]![1] - S[k]![1], S[k + 1]![0] - S[k]![0]);
            expect(Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))).toBeLessThan(0.8);
          }
        }
  });

  it("gives each visit its own pond and its own swim", () => {
    const a = pondOf(STAGE, 1),
      b = pondOf(STAGE, 2);
    expect(a.pads).not.toEqual(b.pads);
    expect(a.markings).not.toEqual(b.markings);
    expect(
      apart(
        head(at(5), NO_EVENTS, { seed: 1, hour: 14 }),
        head(at(5), NO_EVENTS, { seed: 2, hour: 14 }),
      ),
    ).toBeGreaterThan(2);
  });

  it("comes to the middle while words are in the field, and goes back to its wandering after", () => {
    const P = pondOf(STAGE, DAY.seed);
    const middle = [P.W * 0.5, P.H * 0.58];
    const called = writes(NO_EVENTS, at(0), true);
    // Its turn round the middle reaches 1.35 of its orbit across.
    const turn = P.orbit * 1.4 + 1;
    for (let s = 3; s < 20; s += 2) expect(apart(head(at(s), called), middle)).toBeLessThan(turn);
    const free = writes(called, at(20), false);
    const far = Math.max(...[30, 34, 38, 42, 46].map((s) => apart(head(at(s), free), middle)));
    expect(far).toBeGreaterThan(turn);
  });

  it("rings where a pebble falls and where a key is typed", () => {
    const P = pondOf(STAGE, DAY.seed);
    const e = types(dropsPebble(NO_EVENTS, at(1), [0.3, 0.4]), at(1.2));
    const rings = pondFrame(at(1.3), STAGE, e, DAY).rings;
    expect(
      rings.some(
        ([x, y, t0]) =>
          t0 === at(1) && Math.abs(x - 0.3 * P.W) < 1e-9 && Math.abs(y - 0.4 * P.H) < 1e-9,
      ),
    ).toBe(true);
    expect(rings.some(([, , t0]) => t0 === at(1.2))).toBe(true);
  });

  it("drops sent words in as a line, gathers them into a Cell of the first word that leaves, while Aski watches from beside", () => {
    const P = pondOf(STAGE, DAY.seed);
    const e = sends(writes(NO_EVENTS, at(0), true), at(4), "fix the login bug");
    const spot = [e.sent!.spot[0] * P.W, e.sent!.spot[1] * P.H];
    const falling = pondFrame(at(4 + SEND.fall * 0.5), STAGE, e, DAY).marks.filter(
      (m) => m.tone === TONE.ink,
    );
    expect(falling.map((m) => m.ch).join("")).toBe("fixtheloginbug");
    expect(new Set(falling.map((m) => Math.round(m.y))).size).toBe(1);
    const formed = pondFrame(at(4 + SEND.gather + 0.1), STAGE, e, DAY);
    expect(formed.cell?.word).toBe("fix");
    expect(apart(formed.aski.spine[0]!, spot)).toBeGreaterThan(P.len * 0.5);
    const gone = pondFrame(at(4 + SEND.leave + 0.2), STAGE, e, DAY);
    expect(apart(gone.cell!.spine[0]!, spot)).toBeGreaterThan(
      apart(formed.cell!.spine[0]!, spot) + 5,
    );
    expect(gone.cell!.depth).toBeGreaterThan(0.9);
  });

  it("has a moon and fireflies only at night", () => {
    const fire = (hour: number) =>
      pondFrame(at(10), STAGE, NO_EVENTS, { seed: 3, hour }).marks.filter(
        (m) => m.tone === TONE.glow,
      );
    expect(fire(23).length).toBeGreaterThan(0);
    expect(fire(14)).toEqual([]);
    expect(pondFrame(at(10), STAGE, NO_EVENTS, { seed: 3, hour: 23 }).night).toBe(1);
  });

  it("has a frog come by now and then, which leaves with a splash", () => {
    let visits = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      let seen = false;
      for (let s = 0; s < 300 && !seen; s += 0.5)
        seen = pondFrame(at(s), STAGE, NO_EVENTS, { seed, hour: 14 }).marks.some(
          (m) => m.tone === TONE.leaf,
        );
      if (seen) visits++;
    }
    expect(visits).toBeGreaterThanOrEqual(4);
  });
  it("comes to a finger held on the water, follows it, and lingers where it lifted", () => {
    const P = pondOf(STAGE, DAY.seed);
    const near = (e: PondEvents, s: number, spot: readonly [number, number]) =>
      apart(head(at(s), e), [spot[0] * P.W, spot[1] * P.H]);
    const held = holds(NO_EVENTS, at(2), [0.8, 0.3]);
    expect(near(held, 8, [0.8, 0.3])).toBeLessThan(P.len * 1.2);
    const moved = holds(held, at(8), [0.2, 0.6]);
    expect(near(moved, 14, [0.2, 0.6])).toBeLessThan(P.len * 1.2);
    const lifted = holds(moved, at(14), null);
    expect(lifted.held).toBeNull();
    expect(near(lifted, 15, [0.2, 0.6])).toBeLessThan(P.len * 1.2);
    // Lifting a finger that never rested is nothing.
    expect(holds(NO_EVENTS, at(3), null)).toBe(NO_EVENTS);
  });

  it("skips a flicked stone on along its line, each hop shorter and fainter, and sinks it on the water", () => {
    const P = pondOf(STAGE, DAY.seed);
    const e = skips(NO_EVENTS, at(1), [0.2, 0.5], [0.3, 0.5], P);
    const xs = e.stone.map((hop) => hop.spot[0]);
    expect(xs.length).toBeGreaterThan(2);
    const hops = xs.slice(1).map((x, k) => x - xs[k]!);
    for (let k = 1; k < hops.length; k++) expect(hops[k]!).toBeLessThan(hops[k - 1]!);
    expect(hops[0]!).toBeGreaterThan(0);
    // Where it sinks is where Aski comes to look, as to a pebble.
    expect(e.pebble).toMatchObject({ spot: e.stone.at(-1)!.spot, at: e.stone.at(-1)!.at });
    const rings = pondFrame(e.stone.at(-1)!.at + 0.05, STAGE, e, DAY).world;
    const strength = e.stone.map((hop) => rings.find((r) => r[2] === hop.at)![3]);
    expect(strength.at(-1)).toBe(1);
    for (const hop of strength.slice(0, -1)) expect(hop).toBeLessThan(0.5);
    // Flicked off the pond, it never leaves the water.
    const off = skips(NO_EVENTS, at(1), [0.8, 0.5], [0.93, 0.5], P);
    for (const hop of off.stone) expect(hop.spot[0]).toBeLessThanOrEqual(0.96);
    expect(off.stone.length).toBeLessThan(e.stone.length);
  });

  it("sails one paper boat across at a time, drawn whole on the water", () => {
    const P = pondOf(STAGE, DAY.seed);
    const e = sails(NO_EVENTS, at(1));
    expect(sails(e, at(5))).toBe(e);
    expect(boatAt(P, NO_EVENTS, at(5))).toBeNull();
    const [x0] = boatAt(P, e, at(6))!;
    const [x1, , shown] = boatAt(P, e, at(14))!;
    expect(x1).toBeGreaterThan(x0 + 5);
    expect(shown).toBeGreaterThan(0.9);
    const hull = pondFrame(at(14), STAGE, e, DAY).marks.filter((m) => "/\\_".includes(m.ch));
    expect(hull.length).toBeGreaterThanOrEqual(12);
    // Across, it is gone, and another may sail.
    expect(boatAt(P, e, at(60))).toBeNull();
    expect(sails(e, at(60)).boat).toBe(at(60));
  });

  it("rains when a shower is called for: many small drops, then few again", () => {
    const drops = (e: PondEvents, from: number) => {
      const seen = new Set<number>();
      for (let s = from; s < from + 6; s += 0.25)
        for (const r of pondFrame(at(s), STAGE, e, DAY).world) seen.add(r[2]);
      return seen.size;
    };
    const e = rains(NO_EVENTS, at(20));
    expect(drops(e, 22)).toBeGreaterThan(drops(NO_EVENTS, 22) + 8);
    expect(drops(e, 40)).toBe(drops(NO_EVENTS, 40));
  });
});
