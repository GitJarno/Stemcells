import { formatComposerContextReference } from "@t3tools/shared/composerContextReferences";
import type { ComposerContextId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { shownWords } from "./sentWords";

const picture = (label: string) =>
  formatComposerContextReference({
    kind: "image",
    contextId: "a1650c27-708b-4815" as ComposerContextId,
    label,
  });

/** Contract: a draft's picture token and the feed's link to it read as the same words. */
describe("a sent message's words", () => {
  it("drop a picture, in the draft's form and in the feed's", () => {
    const draft = `Look at this ${picture("IMG_0006.jpg")}`;
    const feed = `Look at this [Image 1](t3-context://v1/image/a1650c27-708b-4815)`;
    expect(shownWords(draft)).toBe("Look at this");
    expect(shownWords(feed)).toBe("Look at this");
    expect(shownWords(picture("IMG_0006.jpg"))).toBe("");
  });
});
