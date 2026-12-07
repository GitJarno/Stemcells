import { describe, expect, it } from "vite-plus/test";

import { PILL_STEP, pillLayout, pillMaxWidth, pillTickIndex } from "./pill";

describe("the home header status pill", () => {
  it("hugs its faces tightly up to three plans, then caps width and enables scrolling", () => {
    const maxWidth = pillMaxWidth(393, true, false);
    const three = pillLayout({ hasBattery: true, planCount: 3, maxWidth });
    expect(three.overflows).toBe(false);
    expect(three.width).toBe(three.contentWidth);

    const ten = pillLayout({ hasBattery: true, planCount: 10, maxWidth });
    expect(ten.overflows).toBe(true);
    expect(ten.width).toBe(maxWidth);
    expect(ten.contentWidth).toBeGreaterThan(maxWidth);
  });

  it("scales its cap for upright phones without collapsing on compact screens", () => {
    expect(pillMaxWidth(320, false, true)).toBe(152);
    expect(pillMaxWidth(375, false, true)).toBe(187);
    expect(pillMaxWidth(430, false, true)).toBe(200);
  });

  it("maps scroll offsets to clamped discrete detent indices", () => {
    expect(pillTickIndex(-12, 12)).toBe(0);
    expect(pillTickIndex(0, 12)).toBe(0);
    expect(pillTickIndex(PILL_STEP * 0.4, 12)).toBe(0);
    expect(pillTickIndex(PILL_STEP * 0.6, 12)).toBe(1);
    expect(pillTickIndex(PILL_STEP * 3.1, 12)).toBe(3);
    expect(pillTickIndex(PILL_STEP * 99, 12)).toBe(11);
  });
});
