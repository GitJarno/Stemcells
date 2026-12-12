/**
 * What Aski's place in its chat relies on in upstream, beyond `composerLine.contract.test.ts`.
 * A failure after a sync names the contract that moved; Aski likely floats over upstream's
 * "Send a message" hint or at the wrong height, perches in a chat that hasn't started, or the
 * needs sheet opens under the transcript's minimap.
 */
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { describe, expect, expectTypeOf, it } from "vite-plus/test";

import empty from "../../components/ui/empty.tsx?raw";
import chatView from "../../components/ChatView.tsx?raw";
import chatCanvas from "../../components/chat/ChatCanvas.tsx?raw";
import timeline from "../../components/chat/MessagesTimeline.tsx?raw";
import minimap from "../../components/chat/TimelineMinimap.tsx?raw";

describe("Aski's place in its chat, against upstream", () => {
  it("the empty transcript places its placeholder where perch.css hides it", () => {
    expect(empty).toContain('data-slot="empty"');
    expect(timeline).toMatch(
      /className="relative flex h-full min-h-0 items-center justify-center[^"]*"[\s\S]{0,300}?>\s*\{footerStatus === null \? null : \(\s*<div [^>]*>[\s\S]*?<\/div>\s*\)\}\s*\{hideEmptyPlaceholder \? null : \(\s*<Empty size="compact">[\s\S]*?Send a message to start the conversation\.[\s\S]*?<\/Empty>\s*\)\}\s*<\/div>/,
    );
  });

  it("the chat's canvas and its composer's overlay name themselves, so Aski measures its rise", () => {
    expect(chatCanvas).toContain("data-chat-canvas");
    expect(chatView).toContain('data-chat-composer-overlay="true"');
  });

  it("the transcript's minimap lies at 40, which the needs sheet lies over", () => {
    expect(minimap).toMatch(/"group\/minimap pointer-events-none absolute [^"]*\bz-40\b/);
  });

  it("a chat never sent anything has no latest run", () => {
    expectTypeOf<null>().toExtend<EnvironmentThreadShell["latestRun"]>();
  });
});
