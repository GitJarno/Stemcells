// The phone's home as the Cells' line, as the Mac's column stands each Cell. Each machine says how
// its own Cells are (`read.ts`); Asleep is T3's own, from the chats' shells. Input is a lens over
// Awake: a Cell that asks keeps its place there, and its ask docks in its chat (`ChatAsk.tsx`).

import { effectiveSnoozed, type EnvironmentThreadShell } from "../upstream/threads";
import {
  type CellStanding,
  chatAskOf,
  inputOf,
  type LineStage,
  type Need,
  STAGE_WORDS,
  waitingSince,
} from "./kit";
import type { Reading } from "./read";

export const SEGMENTS: ReadonlyArray<{ readonly id: LineStage; readonly label: string }> = (
  ["needs", "awake", "asleep"] as const
).map((id) => ({ id, label: STAGE_WORDS[id] }));

/** An ask, and the machine it came from: each machine numbers only its own. */
export interface Ask {
  /** The machine and the need's own key: unique across machines. */
  readonly key: string;
  readonly environmentId: string;
  readonly need: Need;
}

/** How an awake Cell is, and since when: its flight's start, its landing, its oldest ask. */
export interface CellState {
  readonly stage: CellStanding["stage"];
  readonly since: string | null;
  /** Its oldest open ask's time, by which Input orders it (`inputOf`); null for none. */
  readonly asked: string | null;
}

type Shell = Parameters<typeof effectiveSnoozed>[0] & {
  readonly id: string;
  readonly environmentId: string;
  readonly projectId: string;
  readonly settledOverride: EnvironmentThreadShell["settledOverride"];
  readonly runtime?: Pick<NonNullable<EnvironmentThreadShell["runtime"]>, "status"> | null;
};

export interface Line<S extends Shell> {
  /** Every ask in reach, oldest first, but those the person just answered. */
  readonly asks: ReadonlyArray<Ask>;
  /** Cells that ask, by their own record, on a machine that hasn't said what they ask yet. */
  readonly unread: ReadonlyArray<S>;
  /** Input: the awake Cells with an ask open, as the Mac's (`inputOf`). */
  readonly needs: ReadonlyArray<S>;
  /** Every Cell not asleep, those that ask too. */
  readonly awake: ReadonlyArray<S>;
  /** Settled, and snoozed until they wake. */
  readonly asleep: ReadonlyArray<S>;
  /** Each awake Cell's state, by `environmentId:id`. */
  readonly states: ReadonlyMap<string, CellState>;
}

export const cellKey = (cell: { readonly environmentId: string; readonly id: string }) =>
  `${cell.environmentId}:${cell.id}`;

/**
 * The line at `now` (an ISO time), from the Cells the home lists and each machine's reading. A
 * machine that hasn't answered (asleep, connecting, still being read, or without the line) stands
 * its Cells where their own records do (`ownState`), so none drops off the line. Keep it the only
 * home: until they answer, every machine looks like one without the line.
 */
export function lineOf<S extends Shell>(
  cells: ReadonlyArray<S>,
  readings: ReadonlyMap<string, Reading>,
  now: string,
  answered: ReadonlySet<string>,
  ownState: (cell: S) => Omit<CellState, "asked">,
): Line<S> {
  const staged = new Map<string, ReadonlyMap<string, CellStanding>>();
  const asks: Ask[] = [];
  for (const [environmentId, reading] of readings) {
    const list = reading.state === "none" ? null : reading.list;
    if (list === null) continue;
    staged.set(environmentId, new Map((list.cells ?? []).map((cell) => [cell.threadId, cell])));
    for (const need of list.needs) {
      const key = askKeyOf(environmentId, need);
      if (!answered.has(key)) asks.push({ key, environmentId, need });
    }
  }
  const asked = waitingSince(
    asks.map(({ environmentId, need }) => ({
      cell: `${environmentId}:${need.parentThreadId ?? need.threadId}`,
      since: need.since,
    })),
  );
  asks.sort((a, b) => a.need.since.localeCompare(b.need.since) || a.need.number - b.need.number);
  const line = { asks, unread: [] as S[], awake: [] as S[], asleep: [] as S[] };
  const states = new Map<string, CellState>();
  for (const cell of cells) {
    if (cell.settledOverride === "settled" || effectiveSnoozed(cell, { now })) {
      line.asleep.push(cell);
      continue;
    }
    const stages = staged.get(cell.environmentId);
    const standing = stages?.get(cell.id);
    // A machine that answered without it: it never flew, or it woke since that reading.
    // A Cell this phone is launching (`preparing`, e.g. while an attachment uploads) has not reached the server yet.
    if (stages !== undefined && standing === undefined && cell.runtime?.status !== "preparing") {
      continue;
    }
    const { stage, since } =
      standing === undefined
        ? ownState(cell)
        : { stage: standing.stage, since: standing.since ?? null };
    const key = cellKey(cell);
    line.awake.push(cell);
    const oldest = asked.get(key) ?? null;
    states.set(key, {
      stage,
      since: since ?? (stage === "needs-you" ? oldest : null),
      asked: oldest,
    });
    if (stage === "needs-you" && stages === undefined) line.unread.push(cell);
  }
  return { ...line, needs: inputOf(line.awake, cellKey, asked), states };
}

/** Aski opens Input's oldest waiting Cell. An unread machine can still have local requests. */
export function nextAskOf<S extends Shell>(line: Line<S>) {
  const first = line.needs[0] ?? line.unread[0];
  return first === undefined ? null : { first, count: line.needs.length + line.unread.length };
}

const askKeyOf = (environmentId: string, need: Need) => `${environmentId}:${need.key}`;

/** The ask a Cell's chat docks (`ChatAsk.tsx`): what `chatAskOf` picks, less those just answered. */
export function chatAskIn(
  reading: Reading | undefined,
  environmentId: string,
  threadId: string,
  answered: ReadonlySet<string>,
): Ask | null {
  const list = reading === undefined || reading.state === "none" ? null : reading.list;
  const open = list && {
    ...list,
    needs: list.needs.filter((need) => !answered.has(askKeyOf(environmentId, need))),
  };
  const need = chatAskOf(open, threadId);
  return need === null ? null : { key: askKeyOf(environmentId, need), environmentId, need };
}

/** The app icon's badge: every ask in reach, wherever it is, read or not. */
export const askCount = (line: Line<Shell>) => line.asks.length + line.unread.length;

/** How many each segment holds in view. */
export function countsOf<S extends Shell>(
  line: Line<S>,
  inView: (cell: { readonly environmentId: string; readonly projectId: string }) => boolean,
): Readonly<Record<LineStage, number>> {
  return {
    needs: line.needs.filter(inView).length,
    awake: line.awake.filter(inView).length,
    asleep: line.asleep.filter(inView).length,
  };
}

/**
 * Whether Asleep reads its next page as the person nears its end: only while Cells are left and
 * no page is on its way. A failed read waits for a tap, or each refusal would ask again.
 */
export function readsNextPage(shelf: {
  readonly hidden: number;
  readonly loading: boolean;
  readonly failed: boolean;
}): boolean {
  return shelf.hidden > 0 && !shelf.loading && !shelf.failed;
}
