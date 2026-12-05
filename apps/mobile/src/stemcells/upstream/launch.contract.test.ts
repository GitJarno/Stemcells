import { describe, expect, it } from "vite-plus/test";

import { LAUNCH_LOOKS } from "../../../../../stemcells/brand/opening.ts";
import { readDefaultMobileThemeVariables } from "../../lib/mobileTheme.test-support";

/**
 * Contract: the launch screen wears the home's ground and the header wordmark's ink, so the app's
 * first frame matches it and the opening's word lands in the header's colour. If this fails after
 * a sync, upstream's default phone theme changed its screen or its foreground: set the launch
 * screen's (`stemcells/brand/opening.ts`) to them and run `stemcells/scripts/render-phone-art`.
 */
describe("the launch screen, against the phone's theme", () => {
  it.each([
    ["night", "dark"],
    ["paper", "light"],
  ] as const)("%s is the %s home's ground and its wordmark's ink", (look, appearance) => {
    const painted = readDefaultMobileThemeVariables(appearance);
    expect(LAUNCH_LOOKS[look]).toEqual({
      ground: painted["--color-screen"],
      ink: painted["--color-foreground"],
    });
  });
});
