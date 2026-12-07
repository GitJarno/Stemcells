/**
 * The phone's home shows a machine's disk once it wants attention: a notice the person can swipe
 * away. A hidden notice stays hidden until the disk has news, never for a set time. The rule
 * lives here once, for the server that keeps the hide and both apps that read it.
 */

/**
 * Below this, free space wants attention soon, and now below half of it: unless the person
 * chose another `warnBelow` for that machine.
 */
export const SOON_BELOW = 20_000_000_000;

/** Below this the disk is full: Cells, and the server's own database, fail to write. */
export const FULL_BELOW = 2_000_000_000;

export interface NoticeDisk {
  readonly free: number;
  /** The person's threshold; `SOON_BELOW` while they haven't chosen. */
  readonly warnBelow?: number | null | undefined;
  /** The free space when the person hid the notice; none while it isn't hidden. */
  readonly hiddenAt?: number | null | undefined;
}

const calm = ({ free, warnBelow }: NoticeDisk) => free >= (warnBelow ?? SOON_BELOW);

/**
 * The hide that still stands: none once the disk is calm again (the next low disk is news), or
 * once it has news, as free space under half of what it was when hidden, or a disk gone full
 * that wasn't. A notice that showed again stays until it's hidden again.
 */
export function hideKept(disk: NoticeDisk): number | undefined {
  const { free, hiddenAt } = disk;
  if (hiddenAt == null || calm(disk)) return undefined;
  const news = free < hiddenAt / 2 || (free < FULL_BELOW && hiddenAt >= FULL_BELOW);
  return news ? undefined : hiddenAt;
}

/** Whether the home shows the disk's notice: it wants attention, and no hide still stands. */
export function noticeShown(disk: NoticeDisk): boolean {
  return !calm(disk) && hideKept(disk) === undefined;
}

/** Free space must recover 25% above `warnBelow` before a new low-space incident can auto-prepare. */
export const AUTO_PREPARE_RECOVERY_FACTOR = 1.25;

/** Minimum spacing between auto-prepared cleanup Cells even if free space swings across the band. */
export const AUTO_PREPARE_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export interface AutoPrepareState {
  readonly enabled: boolean;
  /** Free bytes when the current incident auto-prepared a Cell, or null once recovered. */
  readonly triggeredAtFree: number | null;
  /** Epoch ms of the last auto-prepared Cell, or null. */
  readonly triggeredAtMs: number | null;
}

export type AutoPrepareDecision =
  | { readonly action: "noop" }
  | { readonly action: "reset" }
  | { readonly action: "prepare" };

/**
 * Decides whether the server should silently prepare a read-only cleanup Cell now, reset a
 * recovered incident, or do nothing. Never prepares on a full disk (`< FULL_BELOW`), never
 * duplicates an open Disk Cell, and requires hysteresis + cooldown before firing again.
 */
export function decideAutoPrepare(input: {
  readonly state: AutoPrepareState;
  readonly free: number;
  readonly warnBelow?: number | null | undefined;
  readonly hasOpenDiskCell: boolean;
  readonly nowMs: number;
}): AutoPrepareDecision {
  const { state, free, hasOpenDiskCell, nowMs } = input;
  const warnBelow = input.warnBelow ?? SOON_BELOW;
  if (free >= warnBelow * AUTO_PREPARE_RECOVERY_FACTOR) {
    return state.triggeredAtFree !== null ? { action: "reset" } : { action: "noop" };
  }
  if (!state.enabled) return { action: "noop" };
  if (free < FULL_BELOW || free >= warnBelow) return { action: "noop" };
  if (hasOpenDiskCell) return { action: "noop" };
  if (state.triggeredAtFree !== null) return { action: "noop" };
  if (state.triggeredAtMs !== null && nowMs - state.triggeredAtMs < AUTO_PREPARE_COOLDOWN_MS) {
    return { action: "noop" };
  }
  return { action: "prepare" };
}
