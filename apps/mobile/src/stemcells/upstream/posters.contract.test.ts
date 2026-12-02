import * as NodeFS from "node:fs";

import { describe, expect, it } from "vite-plus/test";

import { trayPosterKey } from "./attachments";

/**
 * Contract: the composer's tray keeps a draft video's first frame under `trayPosterKey`, so a
 * sent message's video tile shows that frame from the tap of Send (`chat/sentMedia.ts`). If this
 * fails after a sync, a sent video's tile waits blank while its frame is taken again.
 */
describe("a draft video's first frame", () => {
  it("is cached under the tray's key", () => {
    const tray = NodeFS.readFileSync(
      new URL("../../components/ComposerAttachmentStrip.tsx", import.meta.url),
      "utf8",
    );
    const tile = NodeFS.readFileSync(
      new URL("../../components/VideoAttachmentTile.tsx", import.meta.url),
      "utf8",
    );
    expect(tray).toContain(
      `const sourceIdentifier = ${"`"}${trayPosterKey("${attachment.id}")}${"`"};`,
    );
    expect(tile).toContain("cacheKey={props.sourceIdentifier}");
  });
});
