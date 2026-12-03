/**
 * Upstream's new chat picker names each project, and our seam ends its row with how many of its
 * Cells are awake and when it was last used, as the phone's list does (`stemcells/seams/web.md`).
 * A failure here after a sync means upstream rewrote the row: put the seam back on top.
 */
import { describe, expect, it } from "vite-plus/test";

import draftHeroHeadline from "../../components/chat/DraftHeroHeadline.tsx?raw";

describe("a project's row in the Mac's new chat picker", () => {
  it("ends with ours after its name, for each project of a group", () => {
    expect(draftHeroHeadline).toMatch(
      /<DraftProjectName value=\{item\.label\} \/>\s*<\/SharedTooltipTrigger>\s*\{entry \? <ProjectSignal refs=\{entry\.group\.memberProjectRefs\} \/> : null\}/,
    );
  });
});
