import { describe, expect, it } from "vite-plus/test";

import { createOpening, type Rect } from "./state";

const at = (rect: Rect | null) => ({ measure: async () => rect });
const window = { width: 400, height: 800 };

describe("the opening's word", () => {
  it("stands while anything holds it, and a release counts once", () => {
    const opening = createOpening();
    const rows = opening.hold("rows");
    const cells = opening.hold("cells");
    rows();
    rows();
    expect(opening.complete()).toBe(false);
    cells();
    expect(opening.complete()).toBe(true);
  });

  it("is held by nothing once it has flown", () => {
    const opening = createOpening();
    opening.fly();
    opening.hold("late");
    expect(opening.complete()).toBe(true);
    expect(opening.phase()).toBe("flying");
  });

  it("lands on the first wordmark shown in the window", async () => {
    const opening = createOpening();
    opening.land(at(null));
    opening.land(at({ x: -200, y: 10, width: 80, height: 15 }));
    opening.land(at({ x: 16, y: 60, width: 80, height: 15 }));
    expect(await opening.target(window)).toEqual({ x: 16, y: 60, width: 80, height: 15 });
  });

  it("fades with no wordmark to land on", async () => {
    const opening = createOpening();
    const gone = opening.land(at({ x: 16, y: 60, width: 80, height: 15 }));
    gone();
    expect(await opening.target(window)).toBeNull();
  });
});
