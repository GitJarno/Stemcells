// oxlint-disable effecttsgo/global-timers -- The client schedules visual arrivals outside the server runtime.
// When each planned row arrives in Awake: Cells come a stagger apart, at most four forming at
// once, and a row is the list's own from the moment it lands. Pure numbers and timers.

import type { Planned } from "./planned.ts";

/** The glyphs a Cell condenses through, as the spawn's (`words/spawn/plan.ts`). */
const GLYPHS = [".", ":", "+", "#", "@"] as const;

/** One beat of the Cells' sprite clock, in ms: `--sc-timing-form-step`. */
export const ARRIVAL_BEAT_MS = 1000 / 12;

export const ARRIVALS = {
  /** Between two Cells arriving, ms: the row one pushes down has cleared its line by the next. */
  stagger: 150,
  /** The most forming at once: the next waits for the oldest to stand. */
  most: 4,
  /** How long a Cell forms before it has its own pixels, in beats: its glyphs, then its blocks. */
  forming: GLYPHS.length + 4,
  /**
   * How long a landed row keeps its place at Awake's top, ms. A new Cell's first states come and
   * go in its first seconds, and a list ordered by latest change would shuffle rows that came
   * together.
   */
  holds: 10_000,
  /** How long a started row waits for the machine to list its Cell before it gives up, ms. */
  giveUp: 60_000,
  /** A row folding away, ms: the lists' move. */
  fold: 350,
} as const;

/**
 * When the next Cell arrives, given when those before it did (`arrived`, ascending, on any one
 * clock in ms): no sooner than `now`, a stagger after the last, and once the fourth before it
 * has formed.
 */
export function nextArrival(
  arrived: ReadonlyArray<number>,
  now: number,
  timing: { readonly stagger: number; readonly forming: number; readonly most: number } = {
    stagger: ARRIVALS.stagger,
    forming: ARRIVALS.forming * ARRIVAL_BEAT_MS,
    most: ARRIVALS.most,
  },
): number {
  const last = arrived[arrived.length - 1];
  const oldest = arrived[arrived.length - timing.most];
  return Math.max(
    now,
    last === undefined ? now : last + timing.stagger,
    oldest === undefined ? now : oldest + timing.forming,
  );
}

/** A planned row standing in Awake. */
export interface Arrival {
  readonly row: Planned;
  /** When it landed, on the clock its platform counts by (`ArrivalDeps`, `now`). */
  readonly at: number;
  /** Whether its Cell forms; else (Reduce Motion) it only fades in. */
  readonly forms: boolean;
  /** `gone`: the machine never listed its Cell, and its row folds away. */
  readonly state: "here" | "gone";
}

/** How long a row waits for Aski's throw to be asked for before it arrives without one: a beat. */
const GRACE = ARRIVAL_BEAT_MS;

export interface ArrivalDeps<From, Slot> {
  readonly now: () => number;
  readonly reduced: () => boolean;
  /** How long Aski's copy flies, ms. */
  readonly travel: () => number;
  readonly takeThrow: (threadId: string) => From | null;
  /** Where the next row lands: its Cell's box at the top of Awake; null while Awake is out of sight. */
  readonly slot: () => Slot | null;
  readonly ready: (from: From) => void;
  readonly playThrow: (from: From, to: Slot, threadId: string) => void;
  /** The Cell of a row that landed at `at` forms from then: its glyphs, then its blocks. */
  readonly forms: (threadId: string, at: number) => void;
}

/** The arrivals of the planned rows `rows()` holds, told of each change by `sync`. */
export function createArrivals<From, Slot>(
  rows: () => ReadonlyArray<Planned>,
  deps: ArrivalDeps<From, Slot>,
) {
  const waiting = new Map<string, ReturnType<typeof setTimeout>>();
  const ending = new Map<string, ReturnType<typeof setTimeout>>();
  const arrivals = new Map<string, Arrival>();
  /** Rows whose birth is over while their plan still names them. */
  const over = new Set<string>();
  /** The arrived rows whose Cells the machine lists. */
  const listed = new Set<string>();
  const landings: number[] = [];
  const listeners = new Set<() => void>();
  let shown: readonly Arrival[] = [];
  let coming: ReadonlySet<string> = new Set();

  const publish = () => {
    shown = [...arrivals.values()];
    if (coming.size !== waiting.size || [...waiting.keys()].some((id) => !coming.has(id)))
      coming = new Set(waiting.keys());
    for (const listener of listeners) listener();
  };
  const rowOf = (threadId: string) => rows().find((row) => row.threadId === threadId);
  const later = (threadId: string, run: () => void, ms: number) => {
    clearTimeout(ending.get(threadId));
    ending.set(threadId, setTimeout(run, Math.max(0, ms)));
  };

  /** Its arrival is over: the machine orders its row from here on, or nothing stands there. */
  const end = (threadId: string) => {
    arrivals.delete(threadId);
    listed.delete(threadId);
    ending.delete(threadId);
    if (rowOf(threadId) !== undefined) over.add(threadId);
    publish();
  };

  /** The row folds away: its plan dropped it, or the machine never listed its Cell. */
  const leave = (threadId: string) => {
    const arrival = arrivals.get(threadId);
    if (arrival === undefined || arrival.state !== "here") return;
    arrivals.set(threadId, { ...arrival, state: "gone" });
    later(threadId, () => end(threadId), ARRIVALS.fold);
    publish();
  };

  /** A listed row keeps its place a while, then is the machine's to order; one it never lists gives up. */
  const expire = (threadId: string) => {
    const arrival = arrivals.get(threadId);
    if (arrival === undefined || arrival.state !== "here") return;
    if (!listed.has(threadId)) return later(threadId, () => leave(threadId), ARRIVALS.giveUp);
    later(threadId, () => end(threadId), arrival.at + ARRIVALS.holds - deps.now());
  };

  const land = (threadId: string, forms: boolean) => {
    waiting.delete(threadId);
    const row = rowOf(threadId);
    if (row === undefined) return;
    const at = deps.now();
    if (forms) deps.forms(threadId, at);
    arrivals.set(threadId, { row, at, forms, state: "here" });
    expire(threadId);
    publish();
  };

  const launch = (threadId: string) => {
    if (rowOf(threadId) === undefined) {
      waiting.delete(threadId);
      return publish();
    }
    if (deps.reduced()) return land(threadId, false);
    const from = deps.takeThrow(threadId);
    const thrown = from !== null && deps.slot() !== null;
    const now = deps.now();
    const lead = thrown ? deps.travel() : 0;
    const lands = nextArrival(landings, now + lead);
    landings.push(lands);
    if (landings.length > ARRIVALS.most * 2) landings.shift();
    if (thrown) {
      deps.ready(from);
      setTimeout(
        () => {
          const to = deps.slot();
          if (to !== null && rowOf(threadId) !== undefined) deps.playThrow(from, to, threadId);
        },
        lands - lead - now,
      );
    }
    waiting.set(
      threadId,
      setTimeout(() => land(threadId, true), lands - now),
    );
  };

  return {
    /** The planned rows changed. */
    sync() {
      const planned = new Map(rows().map((row) => [row.threadId, row]));
      for (const threadId of over) if (!planned.has(threadId)) over.delete(threadId);
      let changed = false;
      for (const [threadId, timer] of waiting) {
        if (planned.has(threadId)) continue;
        clearTimeout(timer);
        waiting.delete(threadId);
        changed = true;
      }
      for (const [threadId, arrival] of arrivals) {
        const row = planned.get(threadId);
        if (row === undefined) {
          leave(threadId);
          continue;
        }
        if (row === arrival.row || arrival.state !== "here") continue;
        arrivals.set(threadId, { ...arrival, row });
        changed = true;
      }
      for (const threadId of planned.keys()) {
        if (arrivals.has(threadId) || waiting.has(threadId) || over.has(threadId)) continue;
        if (deps.reduced()) land(threadId, false);
        else {
          waiting.set(
            threadId,
            setTimeout(() => launch(threadId), GRACE),
          );
          changed = true;
        }
      }
      if (changed) publish();
    },
    /** The machine lists these Cells now: an arrived row among them keeps its place a while longer. */
    listed(threadIds: Iterable<string>) {
      for (const threadId of threadIds) {
        if (!arrivals.has(threadId) || listed.has(threadId)) continue;
        listed.add(threadId);
        expire(threadId);
      }
    },
    /** The rows standing in Awake, in the order they landed; the same array until one changes. */
    read: () => shown,
    /** The threads whose rows are on their way: the machine's own row for one waits until it lands. */
    coming: () => coming,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
