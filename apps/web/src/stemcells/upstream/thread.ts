/**
 * What upstream knows of a chat's thread: its title and its project. Apart
 * from `chat.tsx`, which reaches upstream's chat view, so the line inside
 * that view can read these without importing the view back.
 */
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { isListedThreadLineage } from "@t3tools/contracts";

import {
  readThreadShell,
  readThreadShells,
  useProject,
  useQuietThreadShell,
} from "../../state/entities";
import { isAskisInstance, isKnownAskiThread } from "../aski/setup";
import type { CellRef } from "../tabs/layout";
import { threadRefOf } from "./routes";

/** The chat's title once it is a thread; null while it is an unsent draft. */
export function useCellTitle(cell: CellRef | null): string | null {
  return useQuietThreadShell(cell ? threadRefOf(cell) : null)?.title ?? null;
}

/**
 * Where the chat works: its project's title, as upstream's chat header names
 * it, or upstream's own words for a chat started without a project. Null
 * while the chat is an unsent draft.
 */
export function useCellPlace(
  cell: CellRef | null,
): { readonly name: string; readonly isProject: boolean } | null {
  const shell = useQuietThreadShell(cell ? threadRefOf(cell) : null);
  const project = useProject(shell ? scopeProjectRef(shell.environmentId, shell.projectId) : null);
  if (project === null) return null;
  return project.isScratch
    ? { name: "No project", isProject: false }
    : { name: project.title, isProject: true };
}

/**
 * Whether the chat is settled. Upstream's auto-settle (a merged pull
 * request, a quiet day) sets the same override as the person's settle, so
 * this can't say who settled it (`tabs/handSettles.ts` can). Null while the
 * chat isn't known yet, or is a draft.
 */
export function useCellSettled(cell: CellRef | null): boolean | null {
  const shell = useQuietThreadShell(cell && cell.draftId === null ? threadRefOf(cell) : null);
  return shell === null ? null : shell.settledOverride === "settled";
}

/**
 * Other non-archived, non-subagent Cells that can take the place of `exclude` when the sole chat
 * of a One-chat window pops out into its own window. Same-project active Cells come first, newest
 * first.
 */
export function readFallbackCells(exclude: CellRef): ReadonlyArray<CellRef> {
  const shells = readThreadShells();
  const current = shells.find(
    (shell) => shell.environmentId === exclude.environmentId && shell.id === exclude.threadId,
  );
  const sameProject = current?.projectId ?? null;
  return shells
    .filter(
      (shell) =>
        !(shell.environmentId === exclude.environmentId && shell.id === exclude.threadId) &&
        shell.archivedAt === null &&
        shell.deletedAt === null &&
        isListedThreadLineage(shell.lineage) &&
        !isAskisInstance(shell.providerInstanceId) &&
        !isAskisInstance(shell.modelSelection.instanceId) &&
        !isKnownAskiThread(shell.id),
    )
    .toSorted((left, right) => {
      const leftActive = Number(left.settledOverride !== "settled");
      const rightActive = Number(right.settledOverride !== "settled");
      if (leftActive !== rightActive) return rightActive - leftActive;
      if (sameProject !== null) {
        const leftSame = Number(left.projectId === sameProject);
        const rightSame = Number(right.projectId === sameProject);
        if (leftSame !== rightSame) return rightSame - leftSame;
      }
      return left.updatedAt < right.updatedAt ? 1 : left.updatedAt > right.updatedAt ? -1 : 0;
    })
    .map((shell) => ({ environmentId: shell.environmentId, threadId: shell.id, draftId: null }));
}

/** Reads whether a non-draft Cell is settled without subscribing to updates. */
export function readCellSettled(cell: CellRef | null): boolean | null {
  if (cell === null || cell.draftId !== null) return null;
  const shell = readThreadShell(threadRefOf(cell));
  return shell === null ? null : shell.settledOverride === "settled";
}
