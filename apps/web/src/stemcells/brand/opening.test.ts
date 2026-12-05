import { describe, expect, it } from "vite-plus/test";

import { WORDMARK } from "../../../../../stemcells/brand/mark.ts";
import {
  BLOOM_FEATHER,
  bloomOf,
  launchStemSvg,
  OPENING_BOX,
  OPENING_EDGE,
  revealAt,
  spanOf,
  WORDMARK_CELLS,
  WORDMARK_STEM,
} from "../../../../../stemcells/brand/opening.ts";

describe("the opening's word", () => {
  it("is the wordmark's own outlines, split between stem and cells", () => {
    expect(WORDMARK_STEM + WORDMARK_CELLS).toBe(WORDMARK);
    expect(spanOf(WORDMARK_STEM).right).toBeLessThan(OPENING_EDGE);
    expect(spanOf(WORDMARK_CELLS).left).toBeGreaterThan(OPENING_EDGE);
  });

  it("ends on the real word's kerning, and starts with cells all under stem", () => {
    const end = revealAt(1);
    expect([end.word, end.cells].map(Math.abs)).toEqual([0, 0]);
    const { cells } = revealAt(0);
    expect(spanOf(WORDMARK_CELLS).right + cells).toBeCloseTo(OPENING_EDGE, 6);
  });

  it("keeps what shows of it centred as cells slides out", () => {
    const middle = OPENING_BOX.x + OPENING_BOX.width / 2;
    for (const progress of [0, 0.25, 0.5, 1]) {
      const { word, cells } = revealAt(progress);
      const right = Math.max(OPENING_EDGE, spanOf(WORDMARK_CELLS).right + cells);
      expect((OPENING_BOX.x + right) / 2 + word).toBeCloseTo(middle, 6);
    }
  });

  it("draws the launch screen's stem where the opening first stands", () => {
    const viewBox = /viewBox="([^"]+)"/.exec(launchStemSvg("#fff", 360))![1]!.split(" ");
    const [x, y, side] = viewBox.map(Number) as [number, number, number];
    expect(x + side / 2).toBeCloseTo((OPENING_BOX.x + OPENING_EDGE) / 2, 2);
    expect(y + side / 2).toBeCloseTo(OPENING_BOX.y + OPENING_BOX.height / 2, 2);
  });
});

describe("the bloom", () => {
  const window = { width: 400, height: 800 };
  const middle = { x: 200, y: 400 };

  it("starts as all ground: the sheets meet over the middle", () => {
    const { edgeAt } = bloomOf(window, middle);
    expect(edgeAt(0)).toBeLessThan(0);
  });

  it("ends with the clear middle past the farthest corner, then the soft edge", () => {
    const { radius, clear, edgeAt } = bloomOf(window, middle);
    expect(radius * clear).toBeGreaterThanOrEqual(Math.hypot(200, 400));
    expect(radius - radius * clear).toBeGreaterThanOrEqual(BLOOM_FEATHER);
    expect(radius - radius * clear).toBeLessThan(BLOOM_FEATHER + 1);
    expect(edgeAt(1)).toBeLessThan(radius);
  });
});
