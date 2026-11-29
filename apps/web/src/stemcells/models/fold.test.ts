import { describe, expect, it } from "vite-plus/test";

import { foldLine } from "./fold";

const NAMES = ["Showcase", "Plan and reads", "Write approval", "Question", "Multi turn"];
/** A track of `room` characters, of which the "+N" takes 5: a name fits its equal share. */
const fitsIn = (room: number) => (shown: readonly string[], folded: boolean) =>
  shown.every((name) => name.length <= (room - (folded ? 5 : 0)) / shown.length);

describe("foldLine", () => {
  it("keeps every family when every name fits whole", () => {
    expect(foldLine(NAMES, 0, fitsIn(100))).toEqual({ shown: NAMES, rest: [] });
  });

  it("shows as many as fit, the rest behind the +N", () => {
    expect(foldLine(NAMES, 0, fitsIn(35))).toEqual({
      shown: ["Showcase", "Plan and reads"],
      rest: ["Write approval", "Question", "Multi turn"],
    });
  });

  it("keeps the lit family in sight, in the last shown place", () => {
    expect(foldLine(NAMES, 4, fitsIn(35))).toEqual({
      shown: ["Showcase", "Multi turn"],
      rest: ["Plan and reads", "Write approval", "Question"],
    });
  });

  it("shows the lit one alone when no two fit", () => {
    expect(foldLine(NAMES, 3, fitsIn(10))).toEqual({
      shown: ["Question"],
      rest: ["Showcase", "Plan and reads", "Write approval", "Multi turn"],
    });
  });
});
