// oxlint-disable effecttsgo/node-builtin-import -- reads the stylesheet on disk.
/**
 * What a chat in a narrow pane relies on in upstream. A failure after a sync names the contract
 * that moved: a chat may lose its end as its pane narrows, the Scroll-to-end pill may sit on the
 * Cell and its line, the placeholder may run over the controls, or a wide table may stop saying
 * it scrolls sideways.
 */
import * as NodeFS from "node:fs";

import { describe, expect, it } from "vite-plus/test";

import chatComposer from "../../components/chat/ChatComposer.tsx?raw";
import chatView from "../../components/ChatView.tsx?raw";
import composerFooterLayout from "../../components/composerFooterLayout.ts?raw";
import promptEditor from "../../components/ComposerPromptEditorTiptap.tsx?raw";
import markdownTable from "../../components/chat/MarkdownTable.tsx?raw";
import messagesTimeline from "../../components/chat/MessagesTimeline.tsx?raw";
import scrollArea from "../../components/ui/scroll-area.tsx?raw";
import timelineOverlays from "../../components/chat/TimelineOverlays.tsx?raw";

/** CSS imports come in empty under test; the stylesheet is read as text. */
const workspaceCss = NodeFS.readFileSync(new URL("../tabs/workspace.css", import.meta.url), "utf8");

describe("a chat in a narrow pane, against upstream", () => {
  it("the transcript holds its end only through growth within a screen, so the pane holds it across a width change", () => {
    expect(messagesTimeline).toContain("maintainScrollAtEndThreshold={1}");
    expect(messagesTimeline).toContain('"messages-timeline-scroll scrollbar-gutter-both');
  });

  it("the Scroll-to-end pill clears the whole composer overlay, the Cell and its line included", () => {
    expect(chatView).toMatch(/<ScrollToEndButton\s+bottom=\{scrollToEndClearance \+ 4\}/);
    expect(timelineOverlays).toContain("style={{ bottom: props.bottom }}");
    expect(chatView).toContain("overlayHeight: nextHeight,");
    expect(composerFooterLayout).toContain(
      "return Math.ceil(input.overlayHeight - (top - contentTop));",
    );
  });

  it("the placeholder is one element the composer can keep to its one row", () => {
    expect(promptEditor).toMatch(
      /\{isEmpty && contextRecords\.size === 0 && placeholder \? \(\s*<div\s*dir="auto"\s*className=\{cn\(\s*"pointer-events-none relative col-start-1 row-start-1 text-start leading-relaxed text-placeholder",/,
    );
    expect(chatComposer).toContain('data-chat-composer-body="true"');
    // workspace.css finds it by that colour class: a selector off by a class
    // matches nothing, and the placeholder runs over the controls again.
    expect(workspaceCss).toContain(
      '[data-stemcells-pane] [data-chat-composer-body="true"] .text-placeholder:not(:has(button)) {',
    );
    // A suggested prompt wraps: its Tab key is the button inside the placeholder.
    expect(promptEditor).toMatch(/\{placeholder\}\s*\{placeholderSuffix\}\s*<\/div>/);
    expect(chatComposer).toMatch(
      /placeholderSuffix=\{\s*offeredPromptSuggestion !== null \? \([\s\S]{0,200}<button/,
    );
  });

  it("a table scrolls sideways in an area with an edge fade sized by --fade-size", () => {
    expect(markdownTable).toMatch(
      /className="chat-markdown-table-container"[\s\S]*?<ScrollArea radius="none" chainVerticalScroll scrollFade/,
    );
    expect(scrollArea).toContain(
      "mask-r-from-[calc(100%-min(var(--fade-size),var(--scroll-area-overflow-x-end)))]",
    );
    expect(scrollArea).toContain('data-slot="scroll-area-viewport"');
  });
});
