import { describe, expect, it } from "vite-plus/test";

import { mediaSet, sheetCell, STILL_BOX } from "./stillBox";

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

describe("a message's set of pictures and videos", () => {
  const rows = (width: number, count: number) => {
    const { columns, cell } = mediaSet(width, count);
    return { columns, rows: Math.ceil(count / columns), cell };
  };

  it("puts two a row on a phone and balances the rows", () => {
    expect(rows(307, 1)).toEqual({ columns: 1, rows: 1, cell: 192 });
    expect(rows(307, 2)).toEqual({ columns: 2, rows: 1, cell: 149 });
    expect(rows(307, 3)).toEqual({ columns: 2, rows: 2, cell: 149 });
  });

  it("uses the open Duo's row: three side by side, four as two by two", () => {
    expect(rows(450, 3)).toEqual({ columns: 3, rows: 1, cell: 144 });
    expect(rows(450, 4)).toEqual({ columns: 2, rows: 2, cell: 192 });
    expect(rows(450, 5)).toEqual({ columns: 3, rows: 2, cell: 144 });
    expect(rows(450, 7)).toEqual({ columns: 3, rows: 3, cell: 144 });
  });

  it("never passes the row, a lone tile's size, or the set's count", () => {
    for (let width = 60; width <= 1400; width += 7) {
      for (let count = 1; count <= 12; count += 1) {
        const { columns, cell } = mediaSet(width, count);
        expect(columns).toBeLessThanOrEqual(count);
        expect(cell).toBeLessThanOrEqual(STILL_BOX.set.maxCell);
        expect(columns * cell + (columns - 1) * STILL_BOX.set.gap).toBeLessThanOrEqual(width);
        if (columns > 2) expect(cell).toBeGreaterThanOrEqual(STILL_BOX.set.minCell);
        if (count > 1) expect(columns).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("keeps two a row in a narrow column", () => {
    expect(rows(200, 4)).toEqual({ columns: 2, rows: 2, cell: 96 });
    expect(rows(200, 1)).toEqual({ columns: 1, rows: 1, cell: 192 });
  });

  it("draws nothing before the row has a width", () => {
    expect(mediaSet(0, 3)).toEqual({ columns: 0, cell: 0 });
  });
});
