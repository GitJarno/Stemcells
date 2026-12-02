/** A draft in upstream's store for the scene's tests: made with words, sent as upstream sends it, and a send undone as a failed one is. */
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";

import {
  DraftId,
  markPromotedDraftThreadByRef,
  restoreFailedDraftThread,
  useComposerDraftStore,
} from "../../composerDraftStore";

const environmentId = EnvironmentId.make("environment-pond");
const threadId = ThreadId.make("thread-pond");

export function draftWith(draftId: string, words: string): void {
  const store = useComposerDraftStore.getState();
  store.setProjectDraftThreadId(
    scopeProjectRef(environmentId, ProjectId.make("project-pond")),
    DraftId.make(draftId),
    { threadId },
  );
  store.setPrompt(DraftId.make(draftId), words);
}

/** Upstream's send, as far as the draft's store sees it (`pond.contract.test.ts`). */
export function sendDraft(draftId: string): void {
  markPromotedDraftThreadByRef(scopeThreadRef(environmentId, threadId));
  useComposerDraftStore.getState().clearComposerContent(DraftId.make(draftId));
}

/** A send that failed: the draft is a draft again, with its words. */
export function unsendDraft(draftId: string, words: string): void {
  const id = DraftId.make(draftId);
  const draft = useComposerDraftStore.getState().getDraftThread(id);
  if (draft) restoreFailedDraftThread(id, draft, threadId);
  useComposerDraftStore.getState().setPrompt(id, words);
}
