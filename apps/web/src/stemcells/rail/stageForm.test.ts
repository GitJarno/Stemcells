import { describe, expect, it } from "vite-plus/test";

import { stageForm } from "./stageForm";

describe("the stages' form", () => {
  it("keeps the words while each fits its room", () => {
    expect(
      stageForm([
        { need: 40, room: 60 },
        { need: 52, room: 60 },
        { need: 60, room: 60 },
      ]),
    ).toBe("words");
  });

  it("turns every stage to its icon when one word would truncate", () => {
    expect(
      stageForm([
        { need: 40, room: 60 },
        { need: 52, room: 60 },
        { need: 62, room: 60 },
      ]),
    ).toBe("icons");
  });

  it("reads layout's rounding as a fit, so a word that just fits doesn't flicker", () => {
    expect(stageForm([{ need: 60.4, room: 60 }])).toBe("words");
    expect(stageForm([{ need: 61, room: 60 }])).toBe("icons");
  });
});
