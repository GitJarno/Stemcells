import { useEffect, useState } from "react";

/** Priority order for serial off-critical-path tab warming on the vertical rail. */
export const RAIL_WARM_ORDER = ["second", "third", "settings", "fourth", "first"] as const;

/** Wait after the active tab settles before warming the first background tab. */
export const WARM_INITIAL_DELAY_MS = 220;

/** Yield between consecutive background tab mounts so the main thread stays responsive. */
export const WARM_YIELD_MS = 140;

/** Pause background warming while a vertical tab transition is settling. */
export const WARM_SETTLE_MS = 260;

/** Settle beat before lazy background-to-foreground refreshes run on an arrived tab. */
export const SETTLE_BEAT_MS = 180;

/**
 * Picks the next single slot to warm serially, or null when every available slot is already
 * mounted or admitted for warming.
 */
export function nextWarmSlot(input: {
  readonly availableSlots: readonly string[];
  readonly activeSlot: string;
  readonly mountedSlots: ReadonlySet<string>;
  readonly warmedSlots: ReadonlySet<string>;
}): string | null {
  const available = new Set(input.availableSlots);
  for (const candidate of RAIL_WARM_ORDER) {
    if (
      candidate !== input.activeSlot &&
      available.has(candidate) &&
      !input.mountedSlots.has(candidate) &&
      !input.warmedSlots.has(candidate)
    ) {
      return candidate;
    }
  }
  for (const candidate of input.availableSlots) {
    if (
      candidate !== input.activeSlot &&
      !input.mountedSlots.has(candidate) &&
      !input.warmedSlots.has(candidate)
    ) {
      return candidate;
    }
  }
  return null;
}

/**
 * Admits secondary vertical-rail tabs for full off-screen warming one at a time, off the
 * critical launch path and paused during tab switches, so every tab is mounted and GPU-warm
 * before its first tap.
 */
export function useSerialTabPrewarm(input: {
  readonly enabled: boolean;
  readonly availableSlots: readonly string[];
  readonly activeSlot: string;
  readonly mountedSlots: ReadonlySet<string>;
}): ReadonlySet<string> {
  const [warmedSlots, setWarmedSlots] = useState<ReadonlySet<string>>(() => new Set());
  const [settledSlot, setSettledSlot] = useState(input.activeSlot);
  const { enabled, availableSlots, activeSlot, mountedSlots } = input;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- pauses background warming while a tab switch is settling
  useEffect(() => {
    const timer = setTimeout(() => setSettledSlot(activeSlot), WARM_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [activeSlot]);

  const activeReady = mountedSlots.has(activeSlot);
  const warmingInFlight = [...warmedSlots].some((slot) => !mountedSlots.has(slot));
  const settled = settledSlot === activeSlot;
  const next =
    enabled && activeReady && settled && !warmingInFlight
      ? nextWarmSlot({ availableSlots, activeSlot, mountedSlots, warmedSlots })
      : null;
  const isFirstWarm = warmedSlots.size === 0;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- schedules one secondary tab warm at a time after the active tab settles and yields between each mount
  useEffect(() => {
    if (next === null) return;
    let idleHandle: number | undefined;
    const delay = isFirstWarm ? WARM_INITIAL_DELAY_MS : WARM_YIELD_MS;
    const timer = setTimeout(() => {
      const admit = () =>
        setWarmedSlots((current) => (current.has(next) ? current : new Set(current).add(next)));
      if (typeof requestIdleCallback === "function") {
        idleHandle = requestIdleCallback(admit, { timeout: 1_000 });
      } else {
        admit();
      }
    }, delay);
    return () => {
      clearTimeout(timer);
      if (idleHandle !== undefined && typeof cancelIdleCallback === "function") {
        cancelIdleCallback(idleHandle);
      }
    };
  }, [next, isFirstWarm]);

  return warmedSlots;
}
