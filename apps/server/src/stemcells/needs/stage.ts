/**
 * Every Cell's stage, the same in Aski's roster, its tab and its chat: at work, needs you, or done.
 * Facts first: needs you is the list's own cards, and at work is a run under way or work its turn
 * waits on; done is what's left. A Cell whose turn ended on `Left: waiting` has landed: nothing
 * runs until it's woken. Pure.
 */
import * as DateTime from "effect/DateTime";

import type { Judged } from "../ledger/facts.ts";
import { backgroundWorkHolds, isSnoozed, type Shell } from "../upstream/needs.ts";
import type { Stop } from "../../../../../stemcells/closeOut/closeOut.ts";
import { ACTIVE_RUN, askiThreadOf, type Need } from "./derive.ts";
import type { Acted, Brief } from "./evidence.ts";
import { landingOf, type Landing } from "./verdict.ts";

export type Stage = "working" | "needs-you" | "done";

export interface CellStanding {
  readonly threadId: string;
  readonly projectId: string;
  /** Its chat's title: what it is on. */
  readonly title: string;
  readonly stage: Stage;
  /** Its own word: what it delivered, or what is left and who it waits on. */
  readonly line: string | null;
  /** When it was made: the roster lists the newest first and never reorders. */
  readonly createdAt: string;
  /**
   * When this stage began: its run's start while at work, its run's end once done or held; else
   * null.
   */
  readonly since: string | null;
  /**
   * The condition that holds it, by its key (`conditions.ts`): stopped by a cause it shares,
   * so neither asking nor flying. The stage stays `working` for a reader from before this.
   */
  readonly holds: string | null;
  /** How a done Cell landed, and the fact that says so (`verdict.ts`); null at any other stage. */
  readonly landing: Landing | null;
  /** What it was told and what its last run shows; null while it works unasked, or unread. */
  readonly brief: Brief | null;
}

/** When a working Cell started its current work: its run's start, or a newer message steered into it. */
function workingSince(shell: Shell): DateTime.Utc | null {
  const started =
    shell.activityRunStartedAt ?? shell.latestRunStartedAt ?? shell.latestRunRequestedAt ?? null;
  const authored = shell.latestUserAuthoredMessageAt ?? null;
  if (started === null) return authored;
  if (authored === null) return started;
  return DateTime.isGreaterThan(authored, started) ? authored : started;
}

/**
 * The stage of each Cell in reach. A settled, snoozed, archived or deleted
 * Cell has none, nor one that never ran, nor Aski's own chat. A subagent
 * shows through its parent: its card makes the parent need you.
 */
export function standingsOf(
  shells: ReadonlyArray<Shell>,
  needs: ReadonlyArray<Need>,
  stops: ReadonlyMap<string, Stop>,
  now: number,
  briefs: ReadonlyMap<string, Brief> = new Map(),
  /** Which condition holds each Cell (`holdsOf`): a held Cell stands as working. */
  held: ReadonlyMap<string, string> = new Map(),
): ReadonlyArray<CellStanding> {
  const aski = askiThreadOf(shells);
  const needsYou = new Set(needs.flatMap((need) => [need.parentThreadId ?? need.threadId]));
  const standings = shells.flatMap((shell): CellStanding[] => {
    if (shell.deletedAt !== null || shell.archivedAt !== null || shell.settledAt !== null)
      return [];
    if (shell.id === aski || shell.lineage.rootThreadId === aski) return [];
    if (shell.lineage.parentThreadId !== null) return [];
    if (shell.latestRunId === null && shell.activeRunId === null) return [];
    if (isSnoozed(shell, now)) return [];
    const stop = stops.get(shell.id) ?? null;
    const holds = held.get(shell.id) ?? null;
    const atWork =
      ACTIVE_RUN.has(shell.status) ||
      shell.activeRunId !== null ||
      shell.blockedOnThreadWait === true ||
      backgroundWorkHolds(shell) ||
      holds !== null;
    const stage: Stage = needsYou.has(shell.id) ? "needs-you" : atWork ? "working" : "done";
    const brief = briefs.get(shell.id) ?? null;
    const since =
      stage === "done" || (stage === "working" && holds !== null)
        ? (shell.latestRunCompletedAt ?? null)
        : stage === "working"
          ? workingSince(shell)
          : null;
    return [
      {
        threadId: shell.id,
        projectId: shell.projectId,
        title: shell.title,
        stage,
        line: stage === "needs-you" || stop === null ? null : stop.line,
        createdAt: DateTime.formatIso(shell.createdAt),
        since: since == null ? null : DateTime.formatIso(since),
        holds: stage === "working" ? holds : null,
        landing: stage === "done" ? landingOf(shell.status, brief, stop?.waits === true) : null,
        brief,
      },
    ];
  });
  return standings.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Each done Cell whose latest run landed, and how that landing was judged: what the ledger keeps
 * (`judgementOf`). `acted` is what each Cell's run did toward a pull request (`actedOf`).
 */
export function judgedOf(
  cells: ReadonlyArray<CellStanding>,
  shells: ReadonlyMap<string, Shell>,
  acted: ReadonlyMap<string, Acted>,
): Judged[] {
  return cells.flatMap((cell): Judged[] => {
    const shell = shells.get(cell.threadId);
    const runId = shell?.latestRunId ?? null;
    const landedAt = shell?.latestRunCompletedAt ?? null;
    const pullRequest = cell.brief?.pullRequest ?? null;
    if (
      cell.landing === null ||
      shell?.status !== "completed" ||
      runId === null ||
      landedAt == null
    )
      return [];
    return [
      {
        threadId: cell.threadId,
        runId,
        landedAt: DateTime.formatIso(landedAt),
        landing: cell.landing,
        acted: acted.get(cell.threadId) ?? "answered",
        pending: pullRequest?.state === "open" && pullRequest.checks === "pending",
      },
    ];
  });
}
