import { describe, expect, it } from "vite-plus/test";

import { WORDMARK } from "../../../../../stemcells/brand/mark.ts";
import {
  BLOOM_FEATHER,
  BLOOM_THIN,
  BLOOM_WIDE,
  BLOOM_WORD_GONE,
  bloomAt,
  bloomOf,
  groundAt,
  launchStemSvg,
  OPENING_BOX,
  OPENING_EDGE,
  revealAt,
  spanOf,
  WORD_GROUND,
  wordGroundAt,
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
  const header = { x: 50, y: 60 };

  it("starts as all ground over the word: the sheets meet over its middle", () => {
    const start = bloomAt(bloomOf(window, middle, header), 0);
    expect([start.x, start.y]).toEqual([middle.x, middle.y]);
    expect(Math.max(start.edgeX, start.edgeY)).toBeLessThan(0);
    expect(groundAt(0)).toBe(1);
  });

  it("opens around the word as it flies, and ends clear to the farthest corner from its landing", () => {
    const shape = bloomOf(window, middle, header);
    const end = bloomAt(shape, 1);
    expect([end.x, end.y]).toEqual([header.x, header.y]);
    expect(end.scaleX).toBe(end.scaleY);
    const clear = shape.radius * shape.clear * end.scaleY;
    expect(clear).toBeGreaterThanOrEqual(Math.hypot(window.width - 50, window.height - 60));
    expect(end.edgeY).toBeGreaterThan(clear);
  });

  it("parts all around the word's own ground first, as wide as it is", () => {
    const early = bloomAt(bloomOf(window, middle, header), 0.01);
    expect(early.scaleX / early.scaleY).toBeCloseTo(BLOOM_WIDE, 1);
    expect(BLOOM_WIDE).toBeGreaterThan(2);
  });

  it("is drawn big enough for a landing in any corner", () => {
    expect(bloomOf(window, middle, { x: 0, y: 0 }).full).toBeLessThanOrEqual(1);
    expect(bloomOf(window, middle, middle).full).toBeLessThan(1);
    const { radius, clear } = bloomOf(window, middle, middle);
    expect(radius * (1 - clear)).toBeCloseTo(BLOOM_FEATHER, 6);
  });

  it("has brought the whole first screen before the word lands", () => {
    expect(groundAt(BLOOM_THIN.to)).toBe(0);
    expect(BLOOM_THIN.to).toBeLessThan(1);
    expect(groundAt(BLOOM_THIN.from)).toBe(1);
  });
});

describe("the word's own ground", () => {
  it("stays whole until the rest of the ground has gone, and is gone as the word lands", () => {
    expect(WORD_GROUND.lands).toBeGreaterThanOrEqual(BLOOM_THIN.to);
    expect(wordGroundAt(WORD_GROUND.lands, true)).toBe(1);
    expect(wordGroundAt(1, true)).toBe(0);
  });

  it("stays under a word that fades where it stands until the word has gone", () => {
    expect(WORD_GROUND.fades).toBeGreaterThanOrEqual(BLOOM_WORD_GONE);
    expect(wordGroundAt(BLOOM_WORD_GONE, false)).toBe(1);
    expect(wordGroundAt(1, false)).toBe(0);
  });
});
