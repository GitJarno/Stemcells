import { describe, expect, it } from "vite-plus/test";

import { pngOf, pngUri } from "../cell/png";
import { askiFace, askiRows, cellFace, pngSize } from "./railIcon";

describe("Aski's face in the rail", () => {
  it("is the body with both eyes cut out, in a margin", () => {
    const rows = askiRows(78, false);
    // 78 pixels of figure and 9 of margin on each side.
    expect(rows).toHaveLength(96);
    const width = rows[0]!.length;
    expect(width).toBeGreaterThan(96);
    expect(width).toBeLessThan(108);
    expect(rows[8]).toMatch(/^\.+$/);
    expect(rows[10]).toMatch(/[1-9a-g]/);
    // Along the eyes' line: ink, a hole, ink, a hole, ink.
    const line = rows[34]!
      .replace(/[1-9a-f]/g, "")
      .replace(/\.+/g, ".")
      .replace(/g+/g, "g");
    expect(line).toBe(".g.g.g.");
  });

  it("wears the answered dot at its shoulder, clear of the eyes", () => {
    const plain = askiRows(78, false);
    const dotted = askiRows(78, true);
    const width = plain[0]!.length;
    // The dot's middle is full ink where the plain face is clear.
    expect(plain[8]![width - 9]).toBe(".");
    expect(dotted[8]![width - 9]).toBe("g");
    // The eyes' line reads the same with it.
    expect(dotted[34]).toBe(plain[34]);
  });

  it("is sized in points for the screen's pixels", () => {
    const face = askiFace(false, 3);
    expect(face.height).toBe(30);
    expect(face.scale).toBe(3);
    expect(pngSize(face.uri)).toEqual({ width: Math.round(face.width * 3), height: 90 });
    expect(askiFace(false, 3)).toBe(face);
    expect(askiFace(true, 3).height).toBe(face.height);
  });

  it("fits a Cell's still to the figure's size", () => {
    const still = pngUri(pngOf(["ab", "ba", "ab"], { a: "#ff0000", b: "#00ff00" }, 3));
    expect(pngSize(still)).toEqual({ width: 6, height: 9 });
    expect(cellFace(still, 2)).toEqual({ uri: still, width: (6 * 26) / 9, height: 26, scale: 2 });
    expect(cellFace("https://example.com/a.png", 2)).toBeNull();
  });
});
