// @effect-diagnostics nodeBuiltinImport:off - reads upstream's files from disk.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

import { describe, expect, it } from "vite-plus/test";

import { FLIGHT_HOOKS } from "./flight";

/**
 * Contract: the Mac's send flight (`send/flight.ts`) finds the composer, its tray, the new row,
 * its bubble and pictures by upstream's own attributes. A failure after a sync: sends stop flying
 * and enter as before, since a flight that finds nothing never starts.
 */
describe("what the send flight finds in upstream's chat", () => {
  const here = NodePath.dirname(NodeURL.fileURLToPath(import.meta.url));
  const read = (path: string) => NodeFS.readFileSync(NodePath.resolve(here, path), "utf8");
  const said = [
    read("../../components/ChatView.tsx"),
    read("../../components/chat/ChatComposer.tsx"),
    read("../../components/chat/ComposerAttachmentStrip.tsx"),
    read("../../components/ComposerPromptEditorTiptap.tsx"),
    read("../../components/chat/MessagesTimeline.tsx"),
    read("../../components/chat/TimelineUserMessageRow.tsx"),
  ].join("\n");

  it("names each place the flight reads", () => {
    for (const attribute of [
      "data-chat-composer-form",
      "data-chat-column",
      "data-chat-composer-expanded-image",
      "data-message-role",
      "data-message-id",
      "data-user-message-bubble",
      "data-user-message-body",
      "data-user-message-collapsed",
    ]) {
      expect(said).toContain(attribute);
    }
    expect(said).toContain('"data-testid": "composer-editor"');
    expect(said).toContain("cursor-zoom-in");
    expect(Object.keys(FLIGHT_HOOKS)).toContain("picture");
  });
});
