// oxlint-disable effecttsgo/node-builtin-import -- Sync attachmentStore contract test over real temp files.
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

import { ChatAttachmentId } from "@t3tools/contracts";
import { afterEach, describe, expect, it } from "vite-plus/test";

import {
  createAttachmentId,
  resolveAttachmentPath,
  resolveAttachmentPathById,
} from "../../attachmentStore.ts";
import {
  attachmentsOffloadFile,
  clearOffloadLookupCache,
  encodeAttachmentOffload,
} from "../disk/attachmentsOffload.ts";

// Pins the `apps/server/src/attachmentStore.ts` offload seam: local files win with zero redirect,
// offloaded files resolve seamlessly when mounted, and missing target paths stay local for claims.

const tempDirs: Array<string> = [];
const freshDir = () => {
  const dir = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "stemcells-att-contract-"));
  tempDirs.push(dir);
  return dir;
};

afterEach(() => {
  clearOffloadLookupCache();
  for (const dir of tempDirs.splice(0)) {
    NodeFS.rmSync(dir, { recursive: true, force: true });
  }
});

describe("attachmentStore offload seam contract", () => {
  it("falls back to the offload folder for missing local files while keeping write paths local", () => {
    const root = freshDir();
    const stateDir = NodePath.join(root, "state");
    const attachmentsDir = NodePath.join(stateDir, "attachments");
    const offloadDir = NodePath.join(root, "external", "attachments");
    NodeFS.mkdirSync(attachmentsDir, { recursive: true });
    NodeFS.mkdirSync(offloadDir, { recursive: true });
    NodeFS.mkdirSync(NodePath.join(stateDir, "stemcells"), { recursive: true });

    NodeFS.writeFileSync(
      attachmentsOffloadFile(stateDir),
      encodeAttachmentOffload({
        version: 1,
        driveId: "UUID-EXT",
        driveName: "External",
        relative: "Stemcells/Mac/attachments",
        path: offloadDir,
        offloadedAt: 1_700_000_000_000,
      }),
    );

    const localId = createAttachmentId("thread-1")!;
    const offloadedImageId = createAttachmentId("thread-1")!;
    const offloadedFileId = createAttachmentId("thread-1", "pdf")!;
    const unclaimedId = createAttachmentId("thread-1")!;

    NodeFS.writeFileSync(NodePath.join(attachmentsDir, `${localId}.png`), "local");
    NodeFS.writeFileSync(NodePath.join(offloadDir, `${localId}.png`), "stale-offload");
    NodeFS.writeFileSync(NodePath.join(offloadDir, `${offloadedImageId}.png`), "remote-img");
    NodeFS.writeFileSync(NodePath.join(offloadDir, `${offloadedFileId}.pdf`), "remote-pdf");

    // 1. Local file always wins over offload copy.
    expect(resolveAttachmentPathById({ attachmentsDir, attachmentId: localId })).toBe(
      NodePath.join(attachmentsDir, `${localId}.png`),
    );

    // 2. Offloaded image and generic file resolve transparently by ID and by ChatAttachment.
    expect(resolveAttachmentPathById({ attachmentsDir, attachmentId: offloadedImageId })).toBe(
      NodePath.join(offloadDir, `${offloadedImageId}.png`),
    );
    expect(resolveAttachmentPathById({ attachmentsDir, attachmentId: offloadedFileId })).toBe(
      NodePath.join(offloadDir, `${offloadedFileId}.pdf`),
    );
    expect(
      resolveAttachmentPath({
        attachmentsDir,
        attachment: {
          type: "image",
          id: ChatAttachmentId.make(offloadedImageId),
          name: "shot.png",
          mimeType: "image/png",
          sizeBytes: 10,
        },
      }),
    ).toBe(NodePath.join(offloadDir, `${offloadedImageId}.png`));

    // 3. Unwritten path (used by AttachmentClaims to verify target destination) stays local.
    expect(
      resolveAttachmentPath({
        attachmentsDir,
        attachment: {
          type: "image",
          id: ChatAttachmentId.make(unclaimedId),
          name: "new.png",
          mimeType: "image/png",
          sizeBytes: 10,
        },
      }),
    ).toBe(NodePath.join(attachmentsDir, `${unclaimedId}.png`));

    // 4. When offload folder disappears (drive unplugged), lookup returns null cleanly.
    NodeFS.rmSync(offloadDir, { recursive: true, force: true });
    expect(
      resolveAttachmentPathById({ attachmentsDir, attachmentId: offloadedImageId }),
    ).toBeNull();
  });
});
