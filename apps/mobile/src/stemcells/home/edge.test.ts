import { describe, expect, it } from "vite-plus/test";

import { homeEdges, ROW_INSET } from "./edge";

describe("the home's edges", () => {
  it("reaches the rail on the folded Duo, where the capsule sits on the column's edge", () => {
    expect(homeEdges("duo-folded", 466)).toEqual({ left: 0, right: -ROW_INSET });
  });

  it("stands in to UIKit's bar margin on an upright iPhone, wider on the largest", () => {
    expect(homeEdges("phone", 402)).toEqual({ left: 16 - ROW_INSET, right: 16 - ROW_INSET });
    expect(homeEdges("phone", 440)).toEqual({ left: 20 - ROW_INSET, right: 20 - ROW_INSET });
  });

  it("leaves a sidebar or a phone on its side as it is", () => {
    expect(homeEdges(null, 951)).toEqual({ left: 0, right: 0 });
  });
});
