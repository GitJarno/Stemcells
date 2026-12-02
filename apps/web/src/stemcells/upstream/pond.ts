/**
 * What the new chat's scene (`ascii/AsciiScene.tsx`) takes from upstream: whether the draft has
 * words, when one is typed and when they are sent, whether it is a casual chat, how many chats its
 * project has had (the fireside's stars) and the agent it will run on. The phone's is its own
 * `upstream/pond.ts`; `pond.contract.test.ts` pins what a send does to a draft.
 */
import { useAtomValue } from "@effect/atom-react";
import { availableScratchWorkspaceRoot } from "@t3tools/client-runtime/operations/projects";
import { isScratchProject } from "@t3tools/client-runtime/state/projects";
import type { EnvironmentId, ProjectId, ScopedProjectRef } from "@t3tools/contracts";
import { Atom } from "effect/reactivity";
import { useSyncExternalStore } from "react";

import { useComposerDraftStore, type DraftId } from "../../composerDraftStore";
import { useProject } from "../../state/entities";
import { useEnvironmentProviders, useEnvironments } from "../../state/environments";
import { environmentThreadShells, olderSettledThreads } from "../../state/threads";
import { readDraftModel, subscribeDraft } from "./draftWords";

type DraftState = ReturnType<typeof useComposerDraftStore.getState>;

/** The project a new chat starts in, as upstream's headline is given it. */
export type DraftProject = ScopedProjectRef;

const promptOf = (state: DraftState, draftId: string) =>
  state.getComposerDraft(draftId as DraftId)?.prompt ?? "";

/** Whether the draft's field holds words, as a boolean, so typing doesn't render its reader. */
export function useDraftWriting(draftId: string): boolean {
  return useComposerDraftStore((state) => promptOf(state, draftId).trim().length > 0);
}

const sentOf = (state: DraftState, draftId: string) =>
  (state.getDraftSession(draftId as DraftId)?.promotedTo ?? null) !== null;

/**
 * Hears the draft outside React, so typing renders nothing: `words` each time they change, with
 * whether they grew (a key typed), and `sent` once when the draft is sent, with the words that
 * went. Upstream marks a sent draft promoted and then clears its words. Returns the unsubscribe.
 */
export function watchDraft(
  draftId: string,
  hears: {
    readonly words: (words: string, grew: boolean) => void;
    readonly sent: (words: string) => void;
  },
): () => void {
  let words = promptOf(useComposerDraftStore.getState(), draftId);
  let sent = sentOf(useComposerDraftStore.getState(), draftId);
  return useComposerDraftStore.subscribe((state) => {
    const was = sent;
    sent = sentOf(state, draftId);
    if (sent && !was && words.trim().length > 0) hears.sent(words);
    const next = promptOf(state, draftId);
    if (next === words) return;
    const grew = next.length > words.length;
    words = next;
    if (!sent) hears.words(next, grew);
  });
}

/** Whether the draft is a casual chat: in the scratch project, as upstream's headline reads it. */
export function useIsCasualDraft(projectRef: DraftProject | null): boolean {
  const project = useProject(projectRef);
  const { environments } = useEnvironments();
  if (project === null) return false;
  const environment = environments.find((each) => each.environmentId === project.environmentId);
  return isScratchProject(
    project,
    availableScratchWorkspaceRoot(environment?.connection.phase, environment?.serverConfig),
  );
}

const chatsAtom = Atom.family((environmentId: EnvironmentId) =>
  Atom.family((projectId: ProjectId) =>
    Atom.make(
      (get) =>
        (get(olderSettledThreads.olderSettledAtom(environmentId))?.counts.get(projectId) ?? 0) +
        (get(environmentThreadShells.environmentThreadRefsByProjectAtom(environmentId)).get(
          projectId,
        )?.length ?? 0),
    ).pipe(Atom.withLabel(`stemcells:project-chats:${environmentId}:${projectId}`)),
  ),
);

const NO_CHATS = Atom.make(0).pipe(Atom.withLabel("stemcells:project-chats:none"));

/** How many chats a project has had, loaded or only counted as older and settled. */
export function useChatsIn(projectRef: DraftProject | null): number {
  return useAtomValue(
    projectRef === null
      ? NO_CHATS
      : chatsAtom(projectRef.environmentId)(projectRef.projectId as ProjectId),
  );
}

/**
 * The driver of the agent the draft will run on: its own pick, else what a new chat in its
 * project starts on (`readDraftModel`). Its instance id while that instance isn't listed.
 */
export function useDraftDriver(draftId: string, environmentId: string): string | null {
  const instanceId = useSyncExternalStore(
    (changed) => subscribeDraft(draftId, changed),
    () => readDraftModel(draftId)?.instanceId ?? null,
  );
  const providers = useEnvironmentProviders();
  if (instanceId === null) return null;
  const provider = providers
    .get(environmentId as EnvironmentId)
    ?.find((candidate) => candidate.instanceId === instanceId);
  return provider?.driver ?? instanceId;
}

export { useOwnsChatWindowInput } from "../../components/chat/chatWindowInput";
