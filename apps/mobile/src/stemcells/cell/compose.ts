// A Cell's scenes are composed the first time one is shown, a few
// milliseconds each on the phone. A screen of new Cells would pay for all of
// them in its first frame, so a figure asks here and draws once its turn
// comes: a slice of the queue a tick, each slice short of a frame.

import { useCallback, useSyncExternalStore } from "react";

import { opening } from "../opening/state";

/** How long one slice of the queue may run, in milliseconds. */
const SLICE_MS = 8;

const done = new Set<string>();
const queue = new Map<string, () => void>();
const waiting = new Map<string, Set<() => void>>();
let draining = false;
/** While Cells wait their turn, the opening's word stands: the first screen shows every Cell drawn. */
let holding: (() => void) | undefined;

function drain(): void {
  // While the opening curtain covers the screen, compose the queued first-screen Cells in one
  // pass instead of waking React across 8 ms slices; once revealed, slice to stay within a frame.
  const until = opening.phase() === "standing" ? Number.POSITIVE_INFINITY : Date.now() + SLICE_MS;
  const woken: Array<() => void> = [];
  for (const [key, compose] of queue) {
    if (Date.now() > until) break;
    queue.delete(key);
    try {
      compose();
    } finally {
      done.add(key);
      for (const wake of waiting.get(key) ?? []) woken.push(wake);
      waiting.delete(key);
    }
  }
  for (const wake of woken) wake();
  draining = queue.size > 0;
  if (draining) setTimeout(drain, 0);
  else {
    holding?.();
    holding = undefined;
  }
}

/** Whether what `key` names has been composed; asked once, `compose` runs in its turn and the caller draws again. */
export function useComposed(key: string | null, compose: () => void): boolean {
  // Read through a store: the React Compiler caches a module read like `done.has(key)` per key,
  // and an effect misses a key composed between its render and its subscribing.
  const subscribe = useCallback(
    (wake: () => void) => {
      if (key === null || done.has(key)) return () => {};
      const listeners = waiting.get(key) ?? new Set();
      listeners.add(wake);
      waiting.set(key, listeners);
      if (!queue.has(key)) queue.set(key, compose);
      if (!draining) {
        draining = true;
        holding = opening.hold("creatures");
        setTimeout(drain, 0);
      }
      return () => {
        listeners.delete(wake);
      };
    },
    [key, compose],
  );
  return useSyncExternalStore(subscribe, () => key === null || done.has(key));
}
