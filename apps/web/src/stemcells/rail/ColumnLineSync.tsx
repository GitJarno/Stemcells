/**
 * Keeps the open column stage's ordered Cells published when `Cells` isn't mounted (rail or list
 * sidebar modes), so One chat's horizontal swipe and ⌘W settle-next keep working identically.
 */
import { useLayoutEffect, useSyncExternalStore } from "react";

import { inputOf, waitingSince } from "../inbox/loop";
import { onListOf } from "../needs/CardList";
import { useLeaving } from "../needs/leaving";
import { leaving, page } from "../needs/live";
import { useNeeds } from "../needs/stream";
import type { CellStanding } from "../needs/wire";
import { useShelves, type ShelvedCell } from "../upstream/column";
import { usePrimaryEnvironmentId } from "../upstream/needs";
import { useRailProjects } from "../upstream/rail";
import { byRecent, type Launchable } from "./awake";
import { useColumnStore } from "./column";
import { publishColumnLine, type ColumnCell } from "./columnLine";
import { shows } from "./filter";

/** Asleep Cells the list shows before search takes over. */
export const ASLEEP_SHOWN = 30;

/** The time an awake row shows: since it asked, else since its stage began. */
export const sinceOf = (cell: CellStanding, asked: ReadonlyMap<string, string>): string | null =>
  cell.stage === "needs-you" ? (asked.get(cell.threadId) ?? null) : (cell.since ?? null);

/**
 * Awake's order: pins first, as the person set them, then by the time each row shows, latest
 * first.
 */
export function awakeOrder(
  cells: ReadonlyArray<CellStanding>,
  pinned: ReadonlyArray<ShelvedCell>,
  launches: ReadonlyMap<string, Launchable>,
  asked: ReadonlyMap<string, string>,
): { readonly cells: CellStanding[]; readonly pins: number } {
  const pins = new Map(pinned.map((cell, index) => [cell.threadId, index]));
  const first = cells
    .filter((cell) => pins.has(cell.threadId))
    .toSorted((a, b) => pins.get(a.threadId)! - pins.get(b.threadId)!);
  const rest = byRecent(
    cells
      .filter((cell) => !pins.has(cell.threadId))
      .map((cell) => ({
        ...(launches.get(cell.threadId) ?? { createdAt: cell.createdAt, latestRun: null }),
        id: cell.threadId,
        cell,
      })),
    ({ cell }) => sinceOf(cell, asked),
  );
  return { cells: [...first, ...rest.map((each) => each.cell)], pins: first.length };
}

export function ColumnLineSync() {
  const stage = useColumnStore((store) => store.stage);
  const projectKey = useColumnStore((store) => store.project);
  const view = useSyncExternalStore(page.subscribe, page.read, page.read);
  const { cells } = useNeeds();
  const shelves = useShelves();
  const environmentId = usePrimaryEnvironmentId();
  const projects = useRailProjects();
  const sleeping = useLeaving(leaving);
  const project = projects.find((each) => each.key === projectKey) ?? null;
  const here = (cell: { readonly projectId: string }) =>
    project === null || (environmentId !== null && shows(project, environmentId, cell.projectId));
  const onList = onListOf(view);
  const asked = waitingSince(
    onList.map(({ need }) => ({ cell: need.parentThreadId ?? need.threadId, since: need.since })),
  );
  const ordered = awakeOrder((cells ?? []).filter(here), shelves.pinned, shelves.launches, asked);
  const awake: ColumnCell[] =
    environmentId === null
      ? []
      : ordered.cells
          .filter((cell) => !sleeping.has(cell.threadId))
          .map((cell) => ({ environmentId, threadId: cell.threadId }));
  const rows: ReadonlyArray<ColumnCell> =
    stage === "needs"
      ? inputOf(awake, (row) => row.threadId, asked)
      : stage === "awake"
        ? awake
        : shelves.asleep
            .filter(here)
            .slice(0, ASLEEP_SHOWN)
            .map(({ environmentId: envId, threadId }) => ({ environmentId: envId, threadId }));
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Publish the open stage's ordered Cells while Cells isn't mounted.
  useLayoutEffect(() => {
    publishColumnLine(stage, rows);
  }, [stage, rows]);
  return null;
}
