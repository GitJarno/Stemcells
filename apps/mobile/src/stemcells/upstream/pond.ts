// What the new chat's scene (`ascii/AsciiScene.tsx`) takes from upstream: the draft's flow, for its
// words, its model and whether it is a casual chat, and how many chats its project has had, which
// the fireside shows as stars.

import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts";
import { Atom } from "effect/reactivity";

import { environmentThreadShells, olderSettledThreads } from "../../state/threads";

export { useNewTaskFlow } from "../../features/threads/new-task-flow-provider";
export { useAppActive, useReduceMotionEnabled } from "../../lib/appState";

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
export function useChatsIn(
  project: { readonly environmentId: EnvironmentId; readonly id: ProjectId } | null,
): number {
  return useAtomValue(project === null ? NO_CHATS : chatsAtom(project.environmentId)(project.id));
}
