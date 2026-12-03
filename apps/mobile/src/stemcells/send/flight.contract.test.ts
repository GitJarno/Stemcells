// @effect-diagnostics nodeBuiltinImport:off - reads upstream's files: Node can't load React Native.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

import { describe, expect, it } from "vite-plus/test";

/**
 * Contract: the send's ghosts (`send/`) start on the tray's tiles and land on the bubble by
 * upstream's own measures. A failure after a sync: pictures leave from beside their tiles, or the
 * bubble's fill lands a little off the message before it shows.
 */
describe("the shapes the send flies between", () => {
  const here = NodePath.dirname(NodeURL.fileURLToPath(import.meta.url));
  const read = (path: string) => NodeFS.readFileSync(NodePath.resolve(here, path), "utf8");
  const feed = read("../../features/threads/ThreadFeed.tsx");
  const composer = read("../../features/threads/ThreadComposer.tsx");
  const strip = read("../../components/ComposerAttachmentStrip.tsx");

  it("pads the person's words 14 by 10 in a bubble of radius 20", () => {
    expect(feed).toContain('className="min-w-0 rounded-[20px]"');
    expect(feed).toContain(
      '<View className={cn("gap-2 px-3.5 pb-2.5", foldRowId === null && "pt-2.5")}>',
    );
  });

  it("enters the person's message, and so lands its send, only within 3 s of its making", () => {
    expect(feed).toContain("const FRESH_ENTRY_WINDOW_MS = 3_000;");
    expect(feed).toContain("const enterAnimated = isFreshTimestamp(message.createdAt);");
  });

  it("lays the tray's tiles 72 square, 10 apart, 14 in and 8 down", () => {
    expect(strip).toContain("const size = props.imageSize ?? 72;");
    expect(strip).toContain('<View className="flex-row gap-2.5">');
    expect(composer).toContain('className="px-[14px] pb-2.5 pt-2"');
  });
});
