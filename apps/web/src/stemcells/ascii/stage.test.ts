import { describe, expect, it } from "vite-plus/test";

import { stageLayout } from "./stage";

describe("a new chat's scene and headline", () => {
  it("puts the headline a little above 44% of the window, on the pond's lower shore", () => {
    // The iPhone Duo folded, an iPhone and the Duo open.
    expect(stageLayout(678)).toEqual({ scene: 339, headline: 298 });
    expect(stageLayout(874)).toEqual({ scene: 437, headline: 385 });
    expect(stageLayout(669)).toEqual({ scene: 335, headline: 295 });
  });

  it("is never a strip nor the whole of a tall window, and nothing before it is measured", () => {
    expect(stageLayout(400).scene).toBe(220);
    expect(stageLayout(1366).scene).toBe(480);
    expect(stageLayout(0)).toEqual({ scene: 0, headline: 0 });
  });
});
