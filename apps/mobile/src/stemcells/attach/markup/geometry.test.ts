import { describe, expect, it } from "vite-plus/test";

import {
  arrowPaths,
  cropRectToPixels,
  dragCropHandle,
  eraseAtPoint,
  fitImageInBox,
  FULL_CROP,
  hitTestItem,
  isFullCrop,
  screenToImagePoint,
  shouldAppendPoint,
  smoothPath,
} from "./geometry";
import type { MarkupItem } from "./model";

describe("markup geometry", () => {
  it("builds smooth quadratic Bézier paths and supports single-tap dots", () => {
    expect(smoothPath([])).toBe("");
    expect(smoothPath([{ x: 10, y: 20 }])).toBe("M 10 20 L 10.01 20");
    expect(
      smoothPath([
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 20, y: 10 },
      ]),
    ).toBe("M 0 0 Q 10 0 15 5 L 20 10");
    expect(shouldAppendPoint({ x: 0, y: 0 }, { x: 1, y: 1 }, 4)).toBe(false);
    expect(shouldAppendPoint({ x: 0, y: 0 }, { x: 5, y: 0 }, 4)).toBe(true);
  });

  it("computes crisp arrowhead geometry scaled to stroke width", () => {
    const arrow = arrowPaths({ x: 0, y: 0 }, { x: 200, y: 0 }, 10);
    expect(arrow.shaft).toBe("M 0 0 L 200 0");
    expect(arrow.head).toContain("L 200 0 L");
    expect(arrowPaths({ x: 5, y: 5 }, { x: 5, y: 5 }, 10).head).toBe("");
  });

  it("hit-tests and erases strokes, arrows, rectangles, ellipses, and text labels", () => {
    const items: MarkupItem[] = [
      {
        kind: "stroke",
        id: "stroke",
        tool: "pen",
        color: "#FF3B30",
        width: 8,
        opacity: 1,
        points: [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
        ],
      },
      {
        kind: "arrow",
        id: "arrow",
        color: "#0A84FF",
        width: 8,
        from: { x: 0, y: 100 },
        to: { x: 100, y: 100 },
      },
      {
        kind: "rect",
        id: "rect",
        color: "#30D158",
        width: 8,
        from: { x: 200, y: 200 },
        to: { x: 300, y: 300 },
      },
      {
        kind: "ellipse",
        id: "ellipse",
        color: "#FFCC00",
        width: 8,
        from: { x: 400, y: 200 },
        to: { x: 500, y: 300 },
      },
      {
        kind: "text",
        id: "text",
        color: "#FF3B30",
        ink: "#FFFFFF",
        fontSize: 32,
        position: { x: 600, y: 600 },
        text: "Fix here",
      },
    ];

    expect(hitTestItem(items[0]!, { x: 50, y: 6 }, 12)).toBe(true);
    expect(hitTestItem(items[0]!, { x: 50, y: 40 }, 12)).toBe(false);
    expect(hitTestItem(items[1]!, { x: 50, y: 102 }, 12)).toBe(true);
    // Rectangle hits perimeter, not far inside hollow center.
    expect(hitTestItem(items[2]!, { x: 200, y: 250 }, 12)).toBe(true);
    expect(hitTestItem(items[2]!, { x: 250, y: 250 }, 12)).toBe(false);
    // Ellipse hits perimeter, not center.
    expect(hitTestItem(items[3]!, { x: 450, y: 200 }, 12)).toBe(true);
    expect(hitTestItem(items[3]!, { x: 450, y: 250 }, 12)).toBe(false);
    // Text hits pill interior.
    expect(hitTestItem(items[4]!, { x: 600, y: 600 }, 12)).toBe(true);

    const remaining = eraseAtPoint(items, { x: 50, y: 0 }, 12);
    expect(remaining.map((item) => item.id)).toEqual(["arrow", "rect", "ellipse", "text"]);
    expect(eraseAtPoint(items, { x: 999, y: 999 }, 12)).toBe(items);
  });

  it("maps screen touches accurately to image pixels across zoom and pan", () => {
    const fitted = fitImageInBox(1000, 500, 400, 400);
    expect(fitted).toEqual({ x: 0, y: 100, width: 400, height: 200 });

    const center = screenToImagePoint({ x: 200, y: 200 }, { width: 400, height: 400 }, fitted, {
      width: 1000,
      height: 500,
    });
    expect(center).toEqual({ x: 500, y: 250 });

    const zoomed = screenToImagePoint(
      { x: 300, y: 200 },
      { width: 400, height: 400 },
      fitted,
      { width: 1000, height: 500 },
      { scale: 2, translateX: 0, translateY: 0 },
    );
    expect(zoomed.x).toBeCloseTo(625, 3);
    expect(zoomed.y).toBeCloseTo(250, 3);
  });

  it("clamps crop handles and converts normalized crop rects into pixel bounds", () => {
    expect(isFullCrop(FULL_CROP)).toBe(true);
    const dragged = dragCropHandle(FULL_CROP, "tl", 0.25, 0.2);
    expect(isFullCrop(dragged)).toBe(false);
    expect(cropRectToPixels(dragged, 1000, 800)).toEqual({
      originX: 250,
      originY: 160,
      width: 750,
      height: 640,
    });
    const tooSmall = dragCropHandle(FULL_CROP, "tl", 0.99, 0.99);
    expect(tooSmall.width).toBeGreaterThanOrEqual(0.12);
    expect(tooSmall.height).toBeGreaterThanOrEqual(0.12);
  });
});
