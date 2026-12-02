import { describe, expect, it } from "vite-plus/test";

import { EnvironmentId, trayPosterKey } from "../upstream/attachments";
import type { DraftComposerAttachment } from "../upstream/messageImages";
import { rememberSentMedia, type SentMedia, sentMedia, withoutMedia } from "./sentMedia";

const mac = EnvironmentId.make("mac");

function picked(id: string, previewUri: string): DraftComposerAttachment {
  return { id, type: "image", name: `${id}.jpg`, mimeType: "image/jpeg", sizeBytes: 1, previewUri };
}

function filmed(id: string): DraftComposerAttachment {
  const name = `${id}.mov`;
  return { id, type: "file", name, mimeType: "video/quicktime", sizeBytes: 1, fileUri: name };
}

function uploaded(draft: DraftComposerAttachment, attachmentId: string): DraftComposerAttachment {
  return { ...draft, uploadedAttachmentId: attachmentId, uploadEnvironmentId: mac };
}

function sent(id: string) {
  return { type: "image" as const, id, name: `${id}.jpg`, mimeType: "image/jpeg", sizeBytes: 1 };
}

function sentVideo(id: string) {
  return {
    type: "file" as const,
    id,
    name: `${id}.mov`,
    mimeType: "video/quicktime",
    sizeBytes: 1,
  };
}

function sentFile(id: string) {
  return {
    type: "file" as const,
    id,
    name: `${id}.pdf`,
    mimeType: "application/pdf",
    sizeBytes: 1,
  };
}

const tiles = (media: ReadonlyArray<SentMedia>) =>
  media.map((item) => [item.key, item.kind, item.attachmentId, item.localUri]);

describe("a sent message's pictures and videos", () => {
  it("keep their places and this phone's own files from Send to the sent message", () => {
    const drafts = [
      picked("a", "file:///cache/a.jpg"),
      picked("b", "file:///cache/b.jpg"),
      picked("pasted", "data:image/png;base64,AAAA"),
    ];
    expect(tiles(sentMedia(mac, "m1", [], drafts))).toEqual([
      ["0", "picture", null, "file:///cache/a.jpg"],
      ["1", "picture", null, "file:///cache/b.jpg"],
      ["2", "picture", null, "data:image/png;base64,AAAA"],
    ]);

    // Uploads carry a provisional id; delivery gives the sent attachments new ones.
    const uploads = drafts.map((draft, index) => uploaded(draft, `pending-${index}`));
    rememberSentMedia(mac, "m1", sentMedia(mac, "m1", [], uploads));
    expect(tiles(sentMedia(mac, "m1", [sent("s-a"), sent("s-b"), sent("s-pasted")], []))).toEqual([
      ["0", "picture", "s-a", "file:///cache/a.jpg"],
      ["1", "picture", "s-b", "file:///cache/b.jpg"],
      ["2", "picture", "s-pasted", null],
    ]);
    expect(sentMedia(mac, "m2", [sent("s-a")], [])[0]?.localUri).toBeNull();
    expect(sentMedia(EnvironmentId.make("other"), "m1", [sent("s-a")], [])[0]?.localUri).toBeNull();
  });

  it("are one set, pictures first, a video showing the tray's frame from Send on", () => {
    const drafts = [filmed("v1"), picked("p", "file:///cache/p.jpg"), filmed("v2")];
    const pending = sentMedia(mac, "m3", [], drafts);
    expect(tiles(pending)).toEqual([
      ["0", "picture", null, "file:///cache/p.jpg"],
      ["1", "video", null, null],
      ["2", "video", null, null],
    ]);
    expect(pending[1]?.posterKey).toBe(trayPosterKey("v1"));

    rememberSentMedia(mac, "m3", pending);
    const delivered = sentMedia(
      mac,
      "m3",
      [sentVideo("s-v1"), sent("s-p"), sentFile("notes"), sentVideo("s-v2")],
      [],
    );
    expect(delivered.map((item) => [item.key, item.kind, item.id])).toEqual([
      ["0", "picture", "s-p"],
      ["1", "video", "s-v1"],
      ["2", "video", "s-v2"],
    ]);
    expect(delivered[0]?.localUri).toBe("file:///cache/p.jpg");
    expect(delivered.slice(1).map((item) => item.posterKey)).toEqual([
      trayPosterKey("v1"),
      trayPosterKey("v2"),
    ]);
    // A message this phone didn't send takes its frames from the server.
    expect(sentMedia(mac, "m4", [sentVideo("s-v1")], [])[0]?.posterKey).not.toBe(
      trayPosterKey("v1"),
    );
  });

  it("leave upstream's rows only what isn't a picture or a video", () => {
    expect(
      withoutMedia([sent("p"), sentVideo("v"), sentFile("notes")]).map((item) => item.id),
    ).toEqual(["notes"]);
  });
});
