import { describe, expect, it } from "vite-plus/test";

import { sheetCell, STILL_BOX } from "./stillBox";

const fill = (width: number, gap = STILL_BOX.sheet.gap) => {
  const cell = sheetCell(width, gap);
  const columns = Math.floor((width + gap) / (cell + gap));
  return { cell, columns, slack: width - columns * cell - (columns - 1) * gap };
};

describe("a sheet of viewed pictures", () => {
  it("fills the row with cells no larger than a lone tile, at least two a row", () => {
    for (let width = 220; width <= 1400; width += 1) {
      const { cell, columns, slack } = fill(width);
      expect(cell).toBeLessThanOrEqual(STILL_BOX.tile.size);
      expect(columns).toBeGreaterThanOrEqual(2);
      // Whole pixels: at most a pixel a column is left over at the row's end.
      expect(slack).toBeGreaterThanOrEqual(0);
      expect(slack).toBeLessThan(columns);
    }
  });

  it("puts three on a phone, more as the row widens", () => {
    expect(fill(370).columns).toBe(3);
    expect(fill(630).columns).toBe(5);
    expect(fill(900).columns).toBe(8);
  });

  it("draws nothing before the row has a width", () => {
    expect(sheetCell(0, 8)).toBe(0);
  });
});
