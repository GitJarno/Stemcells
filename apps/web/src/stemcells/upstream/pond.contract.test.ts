/**
 * What the new chat's scene relies on to hear a send (`pond.ts`, `watchDraft`): upstream's send
 * marks the draft promoted and only then clears its words, both before it waits on anything.
 */
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import composerSend from "../../components/chat/useComposerSend.ts?raw";
import {
  DraftId,
  markPromotedDraftThreadByRef,
  useComposerDraftStore,
} from "../../composerDraftStore";
import { watchDraft } from "./pond";

const environmentId = EnvironmentId.make("environment-pond");
const draftId = DraftId.make("draft-pond");
const threadId = ThreadId.make("thread-pond");

function draft() {
  const store = useComposerDraftStore.getState();
  store.setProjectDraftThreadId(
    scopeProjectRef(environmentId, ProjectId.make("project-pond")),
    draftId,
    { threadId },
  );
  return store;
}

describe("the scene's contract with upstream's send", () => {
  it("upstream marks a sent draft promoted, then clears its words, before it waits", () => {
    const marks = composerSend.indexOf(
      "if (sentDraftThreadRef) markPromotedDraftThreadByRef(sentDraftThreadRef);",
    );
    const clears = composerSend.indexOf("clearComposerDraftContent(composerDraftTarget);", marks);
    expect(marks).toBeGreaterThan(0);
    expect(clears).toBeGreaterThan(marks);
    expect(composerSend.slice(marks, clears)).not.toContain("await ");
  });

  it("hears words as they change, and a send once with the words that went", () => {
    const store = draft();
    const heard: string[] = [];
    const unwatch = watchDraft(draftId, {
      words: (words, grew) => heard.push(`${grew ? "+" : "-"}${words}`),
      sent: (words) => heard.push(`sent ${words}`),
    });
    store.setPrompt(draftId, "ship");
    store.setPrompt(draftId, "ship it");
    store.setPrompt(draftId, "ship i");
    markPromotedDraftThreadByRef(scopeThreadRef(environmentId, threadId));
    store.clearComposerContent(draftId);
    unwatch();
    expect(heard).toEqual(["+ship", "+ship it", "-ship i", "sent ship i"]);
  });

  it("hears no send for words rubbed out, or for a draft with none", () => {
    const store = draft();
    const heard: string[] = [];
    const unwatch = watchDraft(draftId, {
      words: () => {},
      sent: (words) => heard.push(words),
    });
    store.setPrompt(draftId, "ship");
    store.setPrompt(draftId, "");
    markPromotedDraftThreadByRef(scopeThreadRef(environmentId, threadId));
    unwatch();
    expect(heard).toEqual([]);
  });
});
