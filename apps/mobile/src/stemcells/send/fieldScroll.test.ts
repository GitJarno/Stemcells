import { describe, expect, it } from "vite-plus/test";

import { estimateFieldScroll, fieldScroll, type LaidLine } from "./fieldScroll";

const LINE = 22;
const lines = (count: number): ReadonlyArray<LaidLine> =>
  Array.from({ length: count }, (_, index) => ({
    y: index * LINE,
    height: LINE,
    text: `Line ${index + 1}\n`,
  }));
const editor = { inset: 8, height: 4 * LINE + 16 };

describe("the lines the composer showed", () => {
  it("are all of them while the words fit", () => {
    expect(fieldScroll(lines(3), { ...editor, caret: 21 })).toBe(0);
  });

  it("end at the words' end with the caret there, as after typing or pasting", () => {
    const words = lines(44);
    const end = words.reduce((count, line) => count + line.text.length, 0);
    expect(fieldScroll(words, { ...editor, caret: end })).toBe(44 * LINE + 16 - editor.height);
  });

  it("keep the caret's line in sight from the top when it sits higher up", () => {
    const words = lines(44);
    expect(fieldScroll(words, { ...editor, caret: 2 })).toBe(0);
    const sixth = words.slice(0, 5).reduce((count, line) => count + line.text.length, 0) + 1;
    expect(fieldScroll(words, { ...editor, caret: sixth })).toBe(8 + 6 * LINE - editor.height);
  });

  it("start at the top with no caret known, as a restored draft opens", () => {
    expect(fieldScroll(lines(44), { ...editor, caret: null })).toBe(0);
  });
});

describe("synchronous frame-0 field scroll estimate", () => {
  const sizedEditor = { width: 300, height: 4 * LINE + 16, inset: 8 };
  const look = { fontSize: 16, lineHeight: LINE };

  it("returns 0 immediately for short text that fits in the editor", () => {
    expect(estimateFieldScroll("Hello world", { ...sizedEditor, caret: 11 }, look)).toBe(0);
    expect(estimateFieldScroll("One\nTwo\nThree", { ...sizedEditor, caret: 13 }, look)).toBe(0);
  });

  it("scrolls to the bottom for long text with the caret at the end", () => {
    const body = Array.from({ length: 20 }, (_, i) => `Line ${i + 1}`).join("\n");
    expect(estimateFieldScroll(body, { ...sizedEditor, caret: body.length }, look)).toBe(
      20 * LINE + 16 - sizedEditor.height,
    );
  });

  it("keeps the caret line in view when editing earlier in a long draft", () => {
    const body = Array.from({ length: 20 }, (_, i) => `Line ${i + 1}`).join("\n");
    expect(estimateFieldScroll(body, { ...sizedEditor, caret: 2 }, look)).toBe(0);
    expect(estimateFieldScroll(body, { ...sizedEditor, caret: null }, look)).toBe(0);
  });
});
