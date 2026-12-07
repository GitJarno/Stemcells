// What a project's row reads of its chats where a new Cell's project is chosen
// (`stemcells/projects/signal.ts`), as the Mac's picker reads them (the web's
// `stemcells/upstream/projectUse.ts`): when the person last wrote to each Cell, the time T3
// orders the projects by, and whether it's awake, as the Mac's Cells' column reads it.
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import { getThreadSortTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import type { ScopedProjectRef } from "@t3tools/contracts";

import { type ProjectCell, projectSignal } from "../../../../../stemcells/projects/signal.ts";
import { relativeTime } from "../../lib/time";
import { allAskiChatIds, ASKI_INSTANCE } from "../aski/chat";
import {
  type ProjectPulse,
  type ProjectPulseCell,
  type ProjectPulseMood,
  projectPulseFromCells,
} from "../project/pickerLayout";
import { resolveThreadListV2Status } from "./threads";

function pulseMoodOf(shell: EnvironmentThreadShell, awake: boolean): ProjectPulseMood | null {
  if (!awake) return null;
  const status = resolveThreadListV2Status(shell);
  if (
    status === "approval" ||
    status === "input" ||
    (shell.interactionMode === "plan" && shell.hasActionableProposedPlan)
  ) {
    return "needs-you";
  }
  if (status === "preparing" || status === "working") return "working";
  return "awake";
}

/** A chat as its project's row counts it at `now` (an ISO time); null for one not a Cell. */
function projectCellOf(
  shell: EnvironmentThreadShell,
  now: string,
  aski: ReadonlySet<string>,
): ProjectPulseCell | null {
  if (shell.archivedAt !== null || shell.deletedAt !== null) return null;
  if (
    shell.lineage.parentThreadId !== null ||
    shell.providerInstanceId === ASKI_INSTANCE ||
    aski.has(shell.id)
  ) {
    return null;
  }
  const usedAt = getThreadSortTimestamp(shell, "updated_at");
  const awake = shell.settledOverride !== "settled" && !effectiveSnoozed(shell, { now });
  return {
    usedAt: Number.isFinite(usedAt) ? usedAt : null,
    awake,
    mood: pulseMoodOf(shell, awake),
  };
}

const read = new WeakMap<
  ReadonlyArray<EnvironmentThreadShell>,
  { readonly now: string; readonly cells: ReadonlyMap<string, ProjectPulseCell[]> }
>();

/** Each project's Cells at `now`, by `environmentId:projectId`; every row reading one list shares it. */
function cellsByProject(shells: ReadonlyArray<EnvironmentThreadShell>, now: string) {
  const known = read.get(shells);
  if (known?.now === now) return known.cells;
  const cells = new Map<string, ProjectPulseCell[]>();
  const aski = allAskiChatIds(shells);
  for (const shell of shells) {
    const cell = projectCellOf(shell, now, aski);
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
    (atMs) => relativeTime(new Date(atMs).toISOString(), nowMs),
  );
}

/** Structured live pulse for a project tile in the grid (`ProjectGrid.tsx`), at `nowMs`. */
export function projectPulseOf(
  shells: ReadonlyArray<EnvironmentThreadShell>,
  refs: ProjectRefs,
  nowMs: number,
): ProjectPulse {
  const cells = cellsByProject(shells, new Date(nowMs).toISOString());
  return projectPulseFromCells(
    refs.flatMap((ref) => cells.get(`${ref.environmentId}:${ref.projectId}`) ?? []),
    (atMs) => relativeTime(new Date(atMs).toISOString(), nowMs),
  );
}

export type { ProjectCell, ProjectPulse, ProjectPulseMood };
