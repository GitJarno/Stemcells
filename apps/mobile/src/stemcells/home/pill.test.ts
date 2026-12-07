import { describe, expect, it } from "vite-plus/test";

import { PILL_STEP, pillLayout, pillMaxWidth, pillTickIndex } from "./pill";

describe("the home header status pill", () => {
  it("keeps the wordmark clear on narrow sidebars by capping once plans would crowd it", () => {
    // 304pt sidebar leaves 148pt inside the glass pill after wordmark, margins, and glass chrome.
    const maxWidth = pillMaxWidth(304, false);
    expect(maxWidth).toBe(148);

    const four = pillLayout({ hasBattery: true, planCount: 2, maxWidth });
    expect(four.overflows).toBe(false);
    expect(four.width).toBe(four.contentWidth);

    // 5 items (182pt) overflow on a 304pt sidebar and trim cleanly to a mid-disc peek on the right.
    const five = pillLayout({ hasBattery: true, planCount: 3, maxWidth });
    expect(five.overflows).toBe(true);
    expect(five.width).toBe(128);
    expect(five.maxScroll).toBe(five.contentWidth - 128);
  });

  it("trims an overflowing pill off gap boundaries so the rightmost disc visibly peeks", () => {
    // Four items (folder + battery + 2 plans) end at 144pt; a 146pt cap lands in the gap before
    // the 5th item at 148pt, so width pulls back to show a clean mid-disc peek on the right.
    const layout = pillLayout({ hasBattery: true, planCount: 3, maxWidth: 146 });
    expect(layout.overflows).toBe(true);
    expect(layout.width).toBe(128);
    expect(layout.maxScroll).toBe(layout.contentWidth - 128);
  });

  it("scales its cap with bar width and reserves extra room when search follows on upright phones", () => {
    expect(pillMaxWidth(320, true)).toBe(116);
    expect(pillMaxWidth(375, true)).toBe(171);
    expect(pillMaxWidth(393, true)).toBe(189);
    expect(pillMaxWidth(430, true)).toBe(200);
    expect(pillMaxWidth(350, false)).toBe(194);
    expect(pillMaxWidth(430, false)).toBe(224);
  });

  it("maps scroll offsets across maxScroll to clamped discrete haptic detents", () => {
    // Small single-item overflow still produces a detent tick.
    expect(pillTickIndex(0, 16)).toBe(0);
    expect(pillTickIndex(10, 16)).toBe(1);
    expect(pillTickIndex(24, 16)).toBe(1);

    // Multi-item overflow spaces ticks evenly across the scrollable span.
    expect(pillTickIndex(-12, PILL_STEP * 3)).toBe(0);
    expect(pillTickIndex(0, PILL_STEP * 3)).toBe(0);
    expect(pillTickIndex(PILL_STEP * 0.4, PILL_STEP * 3)).toBe(0);
    expect(pillTickIndex(PILL_STEP * 0.6, PILL_STEP * 3)).toBe(1);
    expect(pillTickIndex(PILL_STEP * 2.1, PILL_STEP * 3)).toBe(2);
    expect(pillTickIndex(PILL_STEP * 99, PILL_STEP * 3)).toBe(3);
  });
});
