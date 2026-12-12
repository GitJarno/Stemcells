import "./appStyles";

import { createRef } from "react";
import { expect, it, vi } from "vite-plus/test";
import { cdp } from "vite-plus/test/browser";

import { collapseExpandedComposerCursor } from "../../composer-logic";
import { DraftId, useComposerDraftStore } from "../../composerDraftStore";
import { composerContextRecordsFromDraft } from "../../components/composerContextPresentation";
import {
  type ComposerPromptEditorHandle,
  ComposerPromptEditorTiptap,
} from "../../components/ComposerPromptEditorTiptap";
import { buildAskAboutPullRequestHandoff } from "../../components/pullRequest/pullRequestDetail.logic";
import { writeHandoffToComposer } from "../../components/pullRequest/usePullRequestActions";
import { act, render } from "./testRender";

it("types after the pull request chip when asking a question in a new Cell", async () => {
  const draftId = DraftId.make("pr-question");
  const store = useComposerDraftStore.getState();
  using _draft = { [Symbol.dispose]: () => store.clearComposerContent(draftId) };
  writeHandoffToComposer(
    draftId,
    buildAskAboutPullRequestHandoff({
      number: 42,
      title: "Keep the cursor in view",
      url: "https://github.com/acme/widgets/pull/42",
      headBranch: "cursor",
      baseBranch: "main",
      state: "open",
      isDraft: false,
    }),
  );
  const draft = store.getComposerDraft(draftId)!;
  const editorRef = createRef<ComposerPromptEditorHandle>();
  await using screen = await render(
    <ComposerPromptEditorTiptap
      editorRef={editorRef}
      value={draft.prompt}
      cursor={collapseExpandedComposerCursor(draft.prompt, draft.prompt.length, false)}
      contextRecords={composerContextRecordsFromDraft(draft)}
      skills={[]}
      disabled={false}
      placeholder=""
      onChange={(value) => store.setPrompt(draftId, value)}
      onPaste={() => {}}
      onCommandKeyDown={() => false}
    />,
  );
  await expect.element(screen.getByRole("button", { name: /#42/ })).toBeVisible();
  await act(() => editorRef.current?.focus());
  await expect.element(screen.getByTestId("composer-editor")).toHaveFocus();
  await cdp().send("Input.insertText", { text: "/" });
  await vi.waitFor(() => expect(store.getComposerDraft(draftId)?.prompt).toBe(draft.prompt + "/"));
});
