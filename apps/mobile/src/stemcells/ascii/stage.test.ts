import { describe, expect, it } from "vite-plus/test";

import { stageHeight } from "./stage";

describe("the new chat's scene", () => {
  it("stands half as tall as the hero is wide on an upright phone", () => {
    expect(stageHeight(402, 874)).toBe(201);
  });

  it("leaves the headline the middle of a wide, short window", () => {
    // The iPhone Duo open: the hero's column is 580 points wide in a window 669 tall.
    expect(stageHeight(580, 669)).toBe(201);
  });

  it("is never a strip, and nothing before it is measured", () => {
    expect(stageHeight(300, 400)).toBe(160);
    expect(stageHeight(0, 874)).toBe(0);
  });
});
