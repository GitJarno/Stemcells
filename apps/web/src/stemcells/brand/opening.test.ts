import { describe, expect, it } from "vite-plus/test";

import { WORDMARK } from "../../../../../stemcells/brand/mark.ts";
import {
  BLOOM_THIN,
  BLOOM_WIDE,
  bloomAt,
  bloomOf,
  curtainProgressAt,
  groundAt,
  launchStemSvg,
  letterRevealAt,
  OPENING_BOX,
  OPENING_EDGE,
  OPENING_EXIT_MS,
  OPENING_MOTION,
  pipeDiveAt,
  pipeRiseAt,
  revealAt,
  spanOf,
  WORDMARK_CELLS,
  WORDMARK_CELLS_LETTERS,
  WORDMARK_STEM,
} from "../../../../../stemcells/brand/opening.ts";

describe("the opening's word", () => {
  it("is the wordmark's own outlines, split into stem and the five letters of cells", () => {
    expect(WORDMARK_STEM + WORDMARK_CELLS).toBe(WORDMARK);
    expect(WORDMARK_CELLS_LETTERS).toHaveLength(5);
    expect(WORDMARK_CELLS_LETTERS.map((letter) => letter.path).join("")).toBe(WORDMARK_CELLS);
    expect(spanOf(WORDMARK_STEM).right).toBeLessThan(OPENING_EDGE);
    expect(spanOf(WORDMARK_CELLS).left).toBeGreaterThan(OPENING_EDGE);
    // Letters are strictly ordered left-to-right in reading order (`c`, `e`, `l`, `l`, `s`).
    for (let i = 1; i < WORDMARK_CELLS_LETTERS.length; i++) {
      expect(WORDMARK_CELLS_LETTERS[i]!.centerX).toBeGreaterThan(
        WORDMARK_CELLS_LETTERS[i - 1]!.centerX,
      );
    }
  });

  it("starts with stem centred and ends on the real word's exact kerning", () => {
    const start = revealAt(0);
    const middle = OPENING_BOX.x + OPENING_BOX.width / 2;
    expect((OPENING_BOX.x + OPENING_EDGE) / 2 + start.word).toBeCloseTo(middle, 6);
    expect(Math.abs(revealAt(1).word)).toBe(0);
  });

  it("buds cells out strictly left-to-right and settles every letter at rest", () => {
    // At 0, every letter is hidden; at 0.2, `c` leads `s` (never spelling "stemls").
    for (let i = 0; i < WORDMARK_CELLS_LETTERS.length; i++) {
      expect(letterRevealAt(i, 0).opacity).toBe(0);
    }
    expect(letterRevealAt(0, 0.25).opacity).toBeGreaterThan(letterRevealAt(4, 0.25).opacity);
    for (let i = 0; i < WORDMARK_CELLS_LETTERS.length; i++) {
      const end = letterRevealAt(i, 1);
      expect(end.opacity).toBe(1);
      expect(Math.abs(end.translateX)).toBe(0);
      expect(Math.abs(end.translateY)).toBe(0);
      expect(end.scale).toBe(1);
    }
  });

  it("draws the launch screen's stem where the opening first stands", () => {
    const viewBox = /viewBox="([^"]+)"/.exec(launchStemSvg("#fff", 360))![1]!.split(" ");
    const [x, y, side] = viewBox.map(Number) as [number, number, number];
    expect(x + side / 2).toBeCloseTo((OPENING_BOX.x + OPENING_EDGE) / 2, 2);
    expect(y + side / 2).toBeCloseTo(OPENING_BOX.y + OPENING_BOX.height / 2, 2);
  });
});

describe("the pipe choreography", () => {
  it("zooms gently toward the camera, then dives cleanly down the pipe", () => {
    const start = pipeDiveAt(0);
    expect(start).toEqual({ scale: 1, translateY: 0, opacity: 1 });
    const crest = pipeDiveAt(OPENING_MOTION.dive * 0.36);
    expect(crest.scale).toBeGreaterThan(1.05);
    expect(crest.scale).toBeLessThan(1.2);
    expect(crest.translateY).toBeLessThan(0);
    expect(crest.opacity).toBe(1);
    const end = pipeDiveAt(OPENING_MOTION.dive);
    expect(end.scale).toBeLessThan(0.5);
    expect(end.translateY).toBeGreaterThan(0);
    expect(end.opacity).toBe(0);
  });

  it("rises out of its header pipe smoothly and settles exactly at rest", () => {
    expect(pipeRiseAt(0).opacity).toBe(0);
    const crest = pipeRiseAt(OPENING_MOTION.rise * 0.42);
    expect(crest.scale).toBeGreaterThan(1.02);
    expect(crest.scale).toBeLessThan(1.15);
    expect(crest.opacity).toBe(1);
    const end = pipeRiseAt(OPENING_MOTION.rise);
    expect(end.opacity).toBe(1);
    expect(end.scale).toBeCloseTo(1, 6);
    expect(Math.abs(end.translateY)).toBeCloseTo(0, 6);
  });

  it("starts parting the curtain at the dive crest and finishes cleanly", () => {
    expect(curtainProgressAt(0)).toBe(0);
    expect(curtainProgressAt(OPENING_MOTION.curtainDelay)).toBe(0);
    expect(
      curtainProgressAt(OPENING_MOTION.curtainDelay + OPENING_MOTION.curtain / 2),
    ).toBeGreaterThan(0.5);
    expect(curtainProgressAt(OPENING_EXIT_MS)).toBe(1);
  });
});

describe("the curtain bloom", () => {
  const window = { width: 400, height: 800 };
  const middle = { x: 200, y: 400 };

  it("starts as all ground over the word: the sheets meet over its middle", () => {
    const start = bloomAt(bloomOf(window, middle), 0);
    expect([start.x, start.y]).toEqual([middle.x, middle.y]);
    expect(Math.max(start.edgeX, start.edgeY)).toBeLessThan(0);
    expect(groundAt(0)).toBe(1);
  });

  it("opens cleanly from centre to clear every corner", () => {
    const shape = bloomOf(window, middle);
    const end = bloomAt(shape, 1);
    expect([end.x, end.y]).toEqual([middle.x, middle.y]);
    expect(end.scaleX).toBe(end.scaleY);
    const clear = shape.radius * shape.clear * end.scaleY;
    expect(clear).toBeGreaterThanOrEqual(Math.hypot(middle.x, middle.y));
    expect(end.edgeY).toBeGreaterThan(clear);
  });

  it("starts wide around the word and parts softly from its first frames", () => {
    const shape = bloomOf(window, middle);
    const early = bloomAt(shape, 0.01);
    expect(early.scaleX / early.scaleY).toBeCloseTo(BLOOM_WIDE, 1);
    expect(BLOOM_WIDE).toBeGreaterThan(2);
    const { scaleY } = bloomAt(shape, 0.1);
    expect(shape.radius * (1 - shape.clear) * scaleY).toBeGreaterThanOrEqual(24);
  });

  it("brings the whole first screen together before finishing", () => {
    expect(groundAt(BLOOM_THIN.to)).toBe(0);
    expect(BLOOM_THIN.to).toBeLessThan(1);
    expect(groundAt(BLOOM_THIN.from)).toBe(1);
  });
});
