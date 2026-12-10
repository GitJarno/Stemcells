/**
 * What the line over a Cell's composer, the composer's halo and its one height rely on in
 * upstream: where the line and plate stand and stack (so halo and veil lie under them), no
 * collapse on a scroll, the field's one height class, a wheel's reach, and the chat's column
 * scrolling. A failure after a sync names the contract that moved.
 */
import { describe, expect, it } from "vite-plus/test";

import chatView from "../../components/ChatView.tsx?raw";
import chatComposer from "../../components/chat/ChatComposer.tsx?raw";
import composerSurface from "../../components/chat/ComposerSurface.tsx?raw";
import promptEditor from "../../components/ComposerPromptEditorTiptap.tsx?raw";

describe("the composer line's contracts with upstream", () => {
  it("stands right before the composer's plate, outside its glass", () => {
    expect(chatView).toMatch(/<Stemcells\.CellComposerLine \/>\s*<ComposerSurface\.Shell\b/);
    // Not one of upstream's attached banners: an attached banner gives the
    // plate a second surface, and the three read as overlapping layers.
    expect(chatComposer).not.toContain("CellComposerLine");
  });

  it("the transcript keeps the height of the overlay the line is in clear at its foot", () => {
    // ChatView measures the overlay holding the composer, line and all, and
    // reserves that height under the transcript's last row.
    expect(chatView).toMatch(
      /ref=\{\(overlay: HTMLDivElement \| null\) => \{\s*setComposerOverlayElement\(overlay\);[\s\S]{0,200}?data-chat-composer-overlay="true"[\s\S]*?<Stemcells\.CellComposerLine \/>/,
    );
    expect(chatView).toContain(
      "publishComposerOverlayHeightStable(composerOverlayElement.getBoundingClientRect().height);",
    );
    expect(chatView).toMatch(
      /const publishComposerOverlayHeight = \(height: number\) => \{\s*const nextHeight = Math\.ceil\(height\);[\s\S]{0,200}?setComposerTimelineInset\(nextHeight\);/,
    );
    expect(chatView).toContain("contentInsetEndAdjustment={composerTimelineInset}");
  });

  it("the line and the plate share a block that stacks its own layers, so the halo lies under both", () => {
    // glow.css finds the block as the stack's child that isn't the draft's
    // headline (`.bottom-full`).
    expect(chatView).toMatch(
      /data-chat-composer-stack="true"[^>]*>\s*\{isDraftHeroState \? \([\s\S]*?\) : null\}\s*<div\s+ref=\{draftHeroComposerAnchorRef\}/,
    );
    // It draws the halo as the block's ::before at z-index -1: under the line and
    // the plate only while the block stacks its own layers, upstream draws nothing
    // in its ::before, and the wrapper the two stand in (a draft's notice at its
    // foot) stacks nothing of its own.
    const block = chatView.slice(chatView.indexOf("ref={draftHeroComposerAnchorRef}"));
    expect(block).toMatch(
      /^ref=\{draftHeroComposerAnchorRef\}\s*className="relative z-10"[\s\S]{0,300}?>\s*<ChildThreadApprovals threadRef=\{activeThreadRef\} \/>\s*<div className="relative">\s*<Stemcells\.CellComposerLine \/>\s*<ComposerSurface\.Shell\b/,
    );
  });

  it("the plate stacks its own layers with its ::after free, and keeps room under it, so the veil lies under its glass and reaches the pane's foot", () => {
    // veil.css draws the veil as the plate's ::after at z-index -1: under the
    // glass (its ::before, at 0) only while the plate is a stacking context,
    // and the ::after is free only while upstream draws nothing there. Its
    // foot is the spacer's height, which veil.css repeats.
    const shell = composerSurface.slice(
      composerSurface.indexOf("function Shell("),
      composerSurface.indexOf("const outlineClasses"),
    );
    expect(shell).toContain('data-slot="composer-shell"');
    expect(shell).toContain("group/composer-surface relative isolate ");
    expect(shell).toContain("before:z-0");
    expect(shell).not.toMatch(/\bafter:/);
    // Between them only the wrapper's end and a draft's notice, out of flow.
    expect(chatView).toMatch(
      /<\/ComposerSurface\.Shell>\s*\{isDraftHeroState && composerBannerItems\.length > 0 \? \([\s\S]{0,400}?<div className="absolute inset-x-0 top-full [^"]*">\s*<ComposerBannerStack items=\{composerBannerItems\} detached \/>\s*<\/div>\s*\) : null\}\s*<\/div>\s*<div\s+aria-hidden\s+className="h-\[calc\(env\(safe-area-inset-bottom\)\+1rem\)\] sm:h-\[calc\(env\(safe-area-inset-bottom\)\+1\.25rem\)\]"/,
    );
  });

  it("the composer never rests into one line on a scroll", () => {
    // Upstream dropped its scroll collapse; one coming back would shrink ours again.
    expect(chatComposer).not.toMatch(/ScrollCollapsed|composerScrollGesture/);
  });

  it("the field's height is its classes alone, and it grows to a cap as text is typed", () => {
    // workspace.css lowers the field to one row over upstream's two-line
    // minimum; upstream's cap and scroll still let it grow with what is typed.
    expect(promptEditor).toContain(
      '"composer-tiptap -m-1 block max-h-52 min-h-[round(up,calc(2lh+--spacing(2)),1px)] overflow-y-auto p-1 ',
    );
  });

  it("a wheel over the composer lands on its stack, over the transcript", () => {
    // The overlay lets the pointer through to the transcript; its stack takes
    // it back, and `scrollThrough` passes a vertical wheel on.
    expect(chatView).toMatch(
      /data-chat-composer-overlay="true"[\s\S]{0,300}?"pointer-events-none absolute inset-x-0 bottom-0/,
    );
    expect(chatView).toMatch(
      /data-chat-composer-stack="true"\s+className="[^"]*\bpointer-events-auto\b/,
    );
  });

  it("the chat's column scrolls unless clipped, which glow.css does in a pane, past which the halo reaches", () => {
    expect(chatView).toContain(
      '"flex min-h-0 min-w-0 flex-col overflow-x-hidden",\n          rightPanelMaximized ? "w-0 flex-none" : "flex-1",\n        )}\n        data-chat-column-maximized-away={rightPanelMaximized ? "true" : "false"}\n        data-chat-column',
    );
  });
});
