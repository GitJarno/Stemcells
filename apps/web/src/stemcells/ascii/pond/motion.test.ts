import { describe, expect, it } from "vite-plus/test";

import { CLOCK_START } from "../protocol.ts";
import {
  dropsPebble,
  NO_EVENTS,
  type PondEvents,
  pondFrame,
  pondOf,
  SEND,
  sends,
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
});
