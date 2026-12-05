/**
 * Upstream's composer measures the jump back to a chat's end is docked by (`composer/endDock.css`,
 * `substitutes/TimelineOverlays.tsx`). A failure here after a sync names the measure that moved:
 * the button would stand off the send button, at another height, or over the composer.
 */
import { describe, expect, it } from "vite-plus/test";

import chatView from "../../components/ChatView.tsx?raw";
import chatComposer from "../../components/chat/ChatComposer.tsx?raw";
import composerPrimaryActions from "../../components/chat/ComposerPrimaryActions.tsx?raw";
import composerSurface from "../../components/chat/ComposerSurface.tsx?raw";
import button from "../../components/ui/button.tsx?raw";

describe("the composer's measures the jump to the end docks by", () => {
  it("the send button is 36 px across, 32 px from 640 px, and the jump is as tall", () => {
    expect(composerPrimaryActions).toMatch(
      /const sendButton = \(\s*<button[\s\S]{0,200}"relative isolate flex h-9 w-9 [^"]* sm:h-8 sm:w-8 /,
    );
    expect(button).toContain('icon: "size-9 sm:size-8"');
    expect(button).toContain('default: "h-9 px-[calc(--spacing(3)-1px)] sm:h-8"');
  });

  it("the send button stands one inset in from the surface: the footer's 8 px and its 1 px edge", () => {
    expect(chatComposer).toMatch(
      /data-chat-composer-footer="true"\s+className=\{cn\(\s*"flex min-w-0 flex-nowrap items-center overflow-visible px-2 pb-2"/,
    );
    expect(chatComposer).toMatch(
      /data-chat-composer-main-surface="true"\s+className=\{composerMainSurfaceClassName\(/,
    );
    expect(composerSurface).toMatch(
      /function composerMainSurfaceClassName\(className\?: string\) \{\s*return cn\(\s*"group relative z-10 rounded-2xl p-px"/,
    );
  });

  it("the composer's lane and width, and the clearance it hands the button, from its overlay's top", () => {
    expect(chatView).toContain(
      '"pointer-events-none absolute inset-x-0 bottom-0 z-20 pt-1.5 sm:pt-2"',
    );
    expect(chatView).toMatch(
      /className="chat-composer-lane w-full">\s*<div\s+data-chat-composer-stack="true"\s+className="group\/composer-stack pointer-events-auto relative z-10 mx-auto w-full max-w-\(--chat-content-max-width\)"/,
    );
    expect(chatView).toMatch(/<ScrollToEndButton\s+bottom=\{scrollToEndClearance \+ 4\}/);
    // It measures the button by this mark, to clear only the banners under it.
    expect(chatView).toContain('querySelector<HTMLElement>("[data-scroll-to-end]")');
  });
});
