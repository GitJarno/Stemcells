// oxlint-disable effecttsgo/node-builtin-import -- reads the server's route on disk.
/**
 * What carrying pictures and files between chats (`stemcells/payloads/`,
 * through `payloads.ts`) relies on in upstream. A failure here after a sync
 * names the contract that moved, and what a carried file would then do.
 */
import * as NodeFS from "node:fs";

import { describe, expect, it } from "vite-plus/test";

import chatView from "../../components/ChatView.tsx?raw";
import composerEditor from "../../components/ComposerPromptEditorTiptap.tsx?raw";
import tokenPaste from "../../components/composerInlineTokenPaste.ts?raw";
import chatComposer from "../../components/chat/ChatComposer.tsx?raw";
import composerMentionDrag from "../../components/chat/composerMentionDrag.ts?raw";
import composerStash from "../../components/chat/useComposerStash.ts?raw";
import mediaActions from "../../components/media/MediaActions.tsx?raw";
import sidebarThreadRow from "../../components/sidebar/SidebarThreadRow.tsx?raw";
import attachmentFiles from "../../components/chat/composerAttachmentFiles.ts?raw";
import composerDraftStore from "../../composerDraftStore.ts?raw";
import uploadQueue from "../../lib/attachmentUploadQueue.ts?raw";
import { IMPORT_PATH } from "../payloads/land";

describe("carried pictures' and files' contracts with upstream", () => {
  it("a chat's composer uploads every chip its draft holds, so a landed copy needs no upload of its own", () => {
    // Otherwise a carried picture or file would sit in the draft unsent-able.
    expect(chatComposer).toMatch(
      /const uploadableAttachments = \[\.\.\.composerImages, \.\.\.uploadableFiles\];\s*for \(const attachment of uploadableAttachments\) \{[\s\S]{0,200}?startAttachmentUpload\(\{\s*environmentId,\s*image: attachment,/,
    );
  });

  it("a chip naming an upload on its machine is verified, not uploaded again", () => {
    // Otherwise a server-made copy (a video carried from a chat) would be asked for bytes the page never had.
    expect(uploadQueue).toMatch(
      /input\.image\.type === "file" &&\s*input\.image\.uploadEnvironmentId === input\.environmentId &&\s*input\.image\.uploadedAttachmentId\s*\? \{ persistedAttachmentId: input\.image\.uploadedAttachmentId \}/,
    );
  });

  it("removing a picture revokes its blob URL, so a copy takes a URL of its own", () => {
    // Otherwise the source letting go of a moved picture would blank its copy's thumbnail.
    expect(composerDraftStore).toMatch(
      /removeImage: \(threadRef, imageId\) => \{[\s\S]{0,700}?revokeObjectPreviewUrl\(removedImage\.previewUrl\)/,
    );
    expect(composerDraftStore).toMatch(
      /if \(!previewUrl\.startsWith\("blob:"\)\) \{\s*return;\s*\}\s*URL\.revokeObjectURL\(previewUrl\);/,
    );
  });

  it("a draft keeps out a picture it already has by name, type and size, which landing reports", () => {
    // The key also carries the bytes' fingerprint: same name, type and size
    // with other bytes is another picture.
    expect(attachmentFiles).toContain(
      "return `${image.mimeType}\\u0000${image.sizeBytes}\\u0000${image.name}`;",
    );
  });

  it("restoring a stash refuses files stashed on another machine, as `accepts` says first", () => {
    expect(composerStash).toMatch(
      /const restoreStashEntry = async \(menuEntry: PromptStashEntry\) => \{\s*const filesToVerify = menuEntry\.files \?\? \[\];\s*if \(filesToVerify\.some\(\(file\) => file\.environmentId !== environmentId\)\)/,
    );
  });

  it("landing posts to the route the server mounts", () => {
    const route = NodeFS.readFileSync(
      new URL("../../../../server/src/stemcells/attachments/http.ts", import.meta.url),
      "utf8",
    );
    expect(route).toContain(`export const IMPORT_PATH = "${IMPORT_PATH}";`);
  });
});

/**
 * What a carry dropped on a chat (`payloads/drop.ts`, through the `workspaceFileDrop`
 * substitute) relies on: it lands as files off the disk do.
 */
describe("a carry's contracts with upstream's drop", () => {
  it("a chat hands what its drop target takes to its composer's intake", () => {
    // Otherwise a carried file would skip the checks, previews and upload a dropped one gets.
    expect(chatView).toMatch(
      /const addDroppedFilesToComposer = useStableCallback\(\s*\(files[^)]*\) =>\s*composerRef\.current\?\.addDroppedFiles\(files\)/,
    );
    expect(chatView).toMatch(
      /makeWorkspaceFileDropHandlers\(\{\s*setDragActive: setIsWorkspaceFileDragActive,\s*addFiles: addDroppedFilesToComposer,/,
    );
    expect(chatComposer).toContain("addDroppedFiles: addComposerAttachmentsAndFocus,");
    expect(chatComposer).toMatch(
      /const addComposerAttachmentsAndFocus = \(files: File\[\]\) => \{[\s\S]{0,300}?void addComposerAttachments\(files\)/,
    );
  });

  it("the composer's own drag handlers claim only theirs, leaving a carry to the chat", () => {
    // Otherwise a carry let go over the composer would be taken for a mention.
    expect(composerMentionDrag).toMatch(
      /return \(\s*types\.includes\(COMPOSER_MENTION_DRAG_TYPE\) \|\| types\.includes\(COMPOSER_PULL_REQUEST_DRAG_TYPE\)\s*\);/,
    );
  });

  it("the composer's editor takes a drop of plain text only, so a carry, which has none, passes through", () => {
    // A carry clears a picture's own address and markup (`carry.ts`, `clearData`); an editor
    // that took any drop would claim one, and a drop cursor would promise text where a file lands.
    expect(composerEditor).toContain("dropcursor: false,");
    expect(composerEditor).toMatch(
      /handleDrop: \(view, event, _slice, moved\) => \{\s*const data = event\.dataTransfer;[\s\S]{0,160}?if \(moved \|\| view\.dragging \|\| !data \|\| data\.files\.length > 0\) return false;[\s\S]{0,160}?if \(!target \|\| !readPastedPlainText\(data\)\) return false;/,
    );
    expect(composerEditor.match(/handleDrop|\b(?:drop|dragover|dragenter)\s*[:(]/g)).toHaveLength(
      1,
    );
    expect(tokenPaste).toMatch(
      /export function readPastedPlainText\(clipboardData: Pick<DataTransfer, "getData">\): string \{\s*return clipboardData\s*\.getData\("text\/plain"\)/,
    );
  });

  it("both sortable sidebar rows take drops on the element that names their chat", () => {
    // Otherwise a chip let go over its own chat's row would go back into that chat.
    expect(sidebarThreadRow).toContain("const threadKey = scopedThreadKey(threadRef);");
    expect(sidebarThreadRow).toContain("onFileDropThreads(threadRef, files);");
    const rows = sidebarThreadRow.match(/<li\b[^>]*\{\.\.\.sortableRootProps\}[^>]*>/g) ?? [];
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row).toContain("data-thread-item={threadKey}");
      expect(row).toContain("{...(fileDropHandlers ?? {})}");
    }
  });

  it("media actions draw their child as the element itself, so a carry's handlers reach it", () => {
    expect(mediaActions).toMatch(/<TooltipTrigger\s+render=\{children\}/);
  });
});
