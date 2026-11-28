// The home's stages in their own order over T3's list (`substitutes/useThreadListV2.ts`): Input
// as the Mac's, the longest waiting first; Awake pins first, then by the time each row shows,
// latest first; Asleep the latest asleep first, a timed sleep saying when it wakes. The stage is
// the shelf, so T3's shelf rows go.

import { snoozeWakeLabel } from "@t3tools/client-runtime/state/thread-settled";
import { resolveSettledThreadTimestamp } from "@t3tools/client-runtime/state/thread-sort";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";

import type { ThreadListV2ListItem } from "../../features/threads/threadListV2";
import { byRecent, inputOf, type Launchable, wakesWords } from "../line/kit";
import { cellKey, type CellState } from "../line/line";

type ThreadItem = Extract<ThreadListV2ListItem, { readonly type: "v2-thread" }>;

const isThread = (item: ThreadListV2ListItem): item is ThreadItem => item.type === "v2-thread";

function launchableOf(item: ThreadItem): Launchable & { readonly item: ThreadItem } {
  const { thread } = item.item;
  const requestedAt = thread.latestRun?.requestedAt ?? null;
  return {
    id: thread.id,
    createdAt: thread.createdAt,
    unsettledAt: thread.unsettledAt,
    snoozedUntil: thread.snoozedUntil,
    latestUserAuthoredMessageAt: thread.latestUserAuthoredMessageAt,
    latestRun: requestedAt === null ? null : { requestedAt },
    item,
  };
}

/** Input as the line holds it (`inputOf`); pins and new chats have no place. */
export function inInputOrder(
  items: ReadonlyArray<ThreadListV2ListItem>,
  states: ReadonlyMap<string, CellState>,
): ThreadListV2ListItem[] {
  const asked = new Map<string, string>();
  for (const [key, state] of states) if (state.asked !== null) asked.set(key, state.asked);
  return inputOf(items.filter(isThread), (item) => cellKey(item.item.thread), asked);
}

/** Awake: new chats on their way, the pins in T3's order, then by the time each row shows. */
export function inAwakeOrder(
  items: ReadonlyArray<ThreadListV2ListItem>,
  states: ReadonlyMap<string, CellState>,
): ThreadListV2ListItem[] {
  const threads = items.filter(isThread);
  return [
    ...items.filter((item) => item.type === "v2-pending"),
    ...threads.filter((item) => item.item.pinned),
    ...byRecent(
      threads.filter((item) => !item.item.pinned).map(launchableOf),
      ({ item }) => states.get(cellKey(item.item.thread))?.since,
    ).map((launched) => launched.item),
  ];
}

const msOf = (iso: string | null | undefined) => {
  const ms = Date.parse(iso ?? "");
  return Number.isNaN(ms) ? 0 : ms;
};

function asleepAt(item: ThreadItem): number {
  const { thread } = item.item;
  return msOf(item.item.snoozed ? thread.snoozedAt : resolveSettledThreadTimestamp(thread));
}

/** When a timed sleep wakes, at `now` (an ISO time). */
function wakesAt(thread: Pick<EnvironmentThreadShell, "snoozedUntil">, now: string) {
  const until = thread.snoozedUntil ?? "";
  return wakesWords(msOf(until) <= msOf(now) ? "now" : `in ${snoozeWakeLabel(until, { now })}`);
}

/** Asleep: the latest asleep first, a timed sleep saying when it wakes, at `now` (an ISO time). */
export function inAsleepOrder(
  items: ReadonlyArray<ThreadListV2ListItem>,
  now: string,
): ThreadListV2ListItem[] {
  const at = new Map(items.filter(isThread).map((item) => [item, asleepAt(item)]));
  // The phone's Hermes has no toSorted.
  return [...at.keys()]
    .sort(
      (a, b) =>
        at.get(b)! - at.get(a)! ||
        (a.item.thread.id < b.item.thread.id ? -1 : a.item.thread.id > b.item.thread.id ? 1 : 0),
    )
    .map((item) =>
      item.item.snoozed ? { ...item, snoozeWakeLabelText: wakesAt(item.item.thread, now) } : item,
    );
}

/**
 * A search's hits, which T3 ranks across its shelves: the awake ones first, then those asleep
 * (T3's slim rows, settled or snoozed), each group in T3's rank. A row's divider follows its new
 * neighbour, as T3 sets it.
 */
export function inSearchOrder(items: ReadonlyArray<ThreadListV2ListItem>): ThreadListV2ListItem[] {
  const asleep = (item: ThreadListV2ListItem) => isThread(item) && item.item.variant === "slim";
  const ordered = [...items.filter((item) => !asleep(item)), ...items.filter(asleep)];
  return ordered.map((item, index) => {
    if (item.type !== "v2-thread" && item.type !== "v2-pending") return item;
    const next = ordered[index + 1];
    const showTrailingDivider =
      next?.type === "v2-thread" || (next?.type === "v2-pending" && !next.showPendingDivider);
    return showTrailingDivider === item.showTrailingDivider
      ? item
      : { ...item, showTrailingDivider };
  });
}
