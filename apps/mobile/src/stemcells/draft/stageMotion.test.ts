import { describe, expect, it } from "vite-plus/test";

import { stageLayout } from "../../../../web/src/stemcells/ascii/stage.ts";
import {
  chipsFit,
  chipsShift,
  composerTop,
  restRise,
  sceneRise,
  SHORE_AIR,
  type StageFrame,
  TYPING_GAP,
  typingChipsTop,
} from "./stageMotion";

/** A stage `height` tall with its keyboard `heard` high, standing `share` of the way up. */
function stage(height: number, heard: number, extra: Partial<StageFrame> = {}) {
  const at = (share: number): StageFrame => ({
    whole: height,
    headline: stageLayout(height).headline,
    hero: 200,
    chipsAt: 105,
    chips: 36,
    project: 40,
    rest: 127,
    giveBack: 34,
    heard,
    ...extra,
    keyboard: heard * share,
    share,
  });
  return at;
}

const SHARES = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];

describe("a new chat's stage as the keyboard comes", () => {
  it("leaves the pond where it is on an iPhone, the chips settling just above the composer", () => {
    const iphone = stage(874, 329);
    for (const share of SHARES) expect(sceneRise(iphone(share))).toBe(0);
    const up = iphone(1);
    expect(composerTop(up) - (typingChipsTop(up) + up.chips)).toBe(TYPING_GAP);
    expect(chipsShift(up)).toBeLessThan(0);
  });

  it("raises the pond only as far as keeps its shore clear of the chips on the folded Duo", () => {
    const folded = stage(678, 290, { chips: 72, giveBack: 20 });
    for (const share of SHARES) {
      const now = folded(share);
      const shore = now.headline - sceneRise(now);
      const standing = typingChipsTop(now) - now.project;
      if (sceneRise(now) > 0) expect(shore + SHORE_AIR).toBeCloseTo(standing);
      else expect(shore + SHORE_AIR).toBeLessThanOrEqual(standing);
    }
    expect(sceneRise(folded(1))).toBeGreaterThan(0);
  });

  it("never sinks the chips under the composer, nor lifts them before it reaches them", () => {
    for (const at of [stage(874, 329), stage(678, 290), stage(669, 241, { giveBack: 20 })]) {
      for (const share of SHARES) {
        const now = at(share);
        const under = now.headline - sceneRise(now) + now.chipsAt;
        const foot = under + chipsShift(now) + now.chips;
        expect(foot).toBeLessThanOrEqual(composerTop(now) - TYPING_GAP + 1e-9);
        if (typingChipsTop(now) >= under) expect(chipsShift(now)).toBe(0);
      }
    }
  });

  it("keeps the stage on the open Duo with its keyboard up, where upstream's 380 pt rule swapped it", () => {
    // 669 - 75 - 241 = 353 pt between the bar and the keyboard: under upstream's 380.
    const open = stage(669, 241, { rest: 120, giveBack: 20 });
    expect(chipsFit(open(1), 75)).toBe(true);
  });

  it("hands the pickers to the composer only when even the chips can't stand, and never at rest", () => {
    // A phone on its side: the keyboard takes most of 393 pt.
    const side = stage(393, 200, { rest: 110, giveBack: 0 });
    expect(chipsFit(side(1), 32)).toBe(false);
    expect(chipsFit(stage(393, 0, { rest: 110, giveBack: 0 })(0), 32)).toBe(true);
  });

  it("rises at rest only when the headline and options don't fit above the composer", () => {
    expect(restRise(stage(874, 0)(0))).toBe(0);
    const short = stage(500, 0, { hero: 260 })(0);
    expect(restRise(short)).toBeGreaterThan(0);
    expect(restRise(short)).toBeLessThanOrEqual(short.headline);
    expect(restRise(stage(874, 0, { whole: 0 })(0))).toBe(0);
  });
});
