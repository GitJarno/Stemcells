/**
 * What a project's row reads of its chats where a new Cell's project is chosen
 * (`stemcells/projects/signal.ts`): when the person last wrote to each Cell, the time upstream
 * orders the projects by, and whether it's awake, as the Cells' column reads it (`column.ts`).
 */
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import { getThreadSortTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import type { ScopedProjectRef } from "@t3tools/contracts";

import { type ProjectCell, projectSignal } from "../../../../../stemcells/projects/signal.ts";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useQuietThreadShells } from "../../state/entities";
import { isAskisInstance, isKnownAskiThread } from "../aski/setup";
import { compactAge } from "./cellRow";

/** A chat as its project's row counts it at `now` (an ISO time); null for one not a Cell. */
function projectCellOf(shell: EnvironmentThreadShell, now: string): ProjectCell | null {
  if (shell.archivedAt !== null || shell.deletedAt !== null) return null;
  if (
    shell.lineage.parentThreadId !== null ||
    isAskisInstance(shell.providerInstanceId) ||
    isKnownAskiThread(shell.id)
  ) {
    return null;
  }
  const usedAt = getThreadSortTimestamp(shell, "updated_at");
  return {
    usedAt: Number.isFinite(usedAt) ? usedAt : null,
    awake: shell.settledOverride !== "settled" && !effectiveSnoozed(shell, { now }),
  };
}

const read = new WeakMap<
  ReadonlyArray<EnvironmentThreadShell>,
  { readonly now: string; readonly cells: ReadonlyMap<string, ProjectCell[]> }
>();

/** Each project's Cells at `now`, by `environmentId:projectId`; every row reading one list shares it. */
function cellsByProject(shells: ReadonlyArray<EnvironmentThreadShell>, now: string) {
  const known = read.get(shells);
  if (known?.now === now) return known.cells;
  const cells = new Map<string, ProjectCell[]>();
  for (const shell of shells) {
    const cell = projectCellOf(shell, now);
    if (cell === null) continue;
    const key = `${shell.environmentId}:${shell.projectId}`;
    const list = cells.get(key);
    if (list === undefined) cells.set(key, [cell]);
    else list.push(cell);
  }
  read.set(shells, { now, cells });
  return cells;
}

/** The projects one row stands for: one, or a group's. */
export type ProjectRefs = ReadonlyArray<ScopedProjectRef>;

/** What `shells` say on the row of the projects `refs` name, at `nowMs`. */
export function projectSignalOf(
  shells: ReadonlyArray<EnvironmentThreadShell>,
  refs: ProjectRefs,
  nowMs: number,
): string | null {
  const cells = cellsByProject(shells, new Date(nowMs).toISOString());
  return projectSignal(
    refs.flatMap((ref) => cells.get(`${ref.environmentId}:${ref.projectId}`) ?? []),
    (atMs) => compactAge(new Date(atMs).toISOString(), nowMs),
  );
}

/** The row's words: "2 awake · 3h", or null for a project never used. */
export function useProjectSignal(refs: ProjectRefs): string | null {
  const shells = useQuietThreadShells();
  const minute = useNowMinute();
  return projectSignalOf(shells, refs, Date.parse(`${minute}:00.000Z`));
}
