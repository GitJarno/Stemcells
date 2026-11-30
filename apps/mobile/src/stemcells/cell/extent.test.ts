import { expect, it } from "vite-plus/test";

import { drawnTop } from "./extent";
import { lookOf } from "./kit";

it("finds a bare head six rows down the box, and what Cells wear above it, inside the box", () => {
  expect(drawnTop(undefined)).toBe(6);
  const tops = Array.from({ length: 200 }, (_, at) => drawnTop(lookOf(`Cell ${at}`, "2026-11-30")));
  expect(Math.min(...tops)).toBeLessThan(6);
  expect(Math.min(...tops)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...tops)).toBeLessThanOrEqual(6);
});
