import { describe, expect, it } from "vite-plus/test";

import {
  canRedo,
  canUndo,
  clearItems,
  commitImageChange,
  commitItems,
  createHistory,
  DEFAULT_MARKUP_COLOR,
  fontSizeFor,
  hasMarkupChanges,
  inkForColor,
  type MarkupItem,
  redo,
  strokeWidthFor,
  undo,
} from "./model";

const sampleStroke = (id: string): MarkupItem => ({
  kind: "stroke",
  id,
  tool: "pen",
  color: DEFAULT_MARKUP_COLOR,
  width: 6,
  opacity: 1,
  points: [
    { x: 10, y: 10 },
    { x: 50, y: 50 },
  ],
});

describe("markup history and scaling", () => {
  it("tracks undo, redo, clear, and crop/rotate snapshots cleanly", () => {
    const initial = createHistory({ uri: "file:///a.jpg", width: 1000, height: 1500 });
    expect(canUndo(initial)).toBe(false);
    expect(canRedo(initial)).toBe(false);
    expect(hasMarkupChanges(initial)).toBe(false);

    const withOne = commitItems(initial, [sampleStroke("s1")]);
    expect(canUndo(withOne)).toBe(true);
    expect(hasMarkupChanges(withOne)).toBe(true);

    const withTwo = commitItems(withOne, [sampleStroke("s1"), sampleStroke("s2")]);
    const afterUndo = undo(withTwo);
    expect(afterUndo.present.items.map((item) => item.id)).toEqual(["s1"]);
    expect(canRedo(afterUndo)).toBe(true);

    const afterRedo = redo(afterUndo);
    expect(afterRedo.present.items.map((item) => item.id)).toEqual(["s1", "s2"]);

    const cleared = clearItems(afterRedo);
    expect(cleared.present.items).toEqual([]);
    expect(undo(cleared).present.items).toHaveLength(2);

    const cropped = commitImageChange(withTwo, {
      uri: "file:///cropped.jpg",
      width: 600,
      height: 600,
    });
    expect(cropped.present.imageChanged).toBe(true);
    expect(cropped.present.items).toEqual([]);
    expect(hasMarkupChanges(cropped)).toBe(true);

    const uncropped = undo(cropped);
    expect(uncropped.present.uri).toBe("file:///a.jpg");
    expect(uncropped.present.items).toHaveLength(2);
  });

  it("scales pen, highlighter, and text sizes proportionally to image resolution", () => {
    const penMd = strokeWidthFor("pen", "md", 1000, 2000);
    const penLg = strokeWidthFor("pen", "lg", 1000, 2000);
    const highlighterMd = strokeWidthFor("highlighter", "md", 1000, 2000);
    expect(penLg).toBeGreaterThan(penMd);
    expect(highlighterMd).toBeGreaterThan(penMd * 2.5);
    expect(fontSizeFor("lg", 1000, 2000)).toBeGreaterThan(fontSizeFor("sm", 1000, 2000));
    expect(inkForColor("#FFCC00")).toBe("#1C1C1E");
    expect(inkForColor("#FF3B30")).toBe("#FFFFFF");
  });
});
