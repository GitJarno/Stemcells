import { describe, expect, it } from "vite-plus/test";

import {
  AUTO_PREPARE_COOLDOWN_MS,
  decideAutoPrepare,
  hideKept,
  noticeShown,
  type AutoPrepareState,
  type NoticeDisk,
} from "./notice.ts";

const GB = 1e9;

describe("the disk's notice, swiped away until the disk has news", () => {
  it.each<[string, NoticeDisk, boolean, number | undefined]>([
    ["calm, never hidden", { free: 40 * GB }, false, undefined],
    ["low, never hidden", { free: 8 * GB }, true, undefined],
    [
      "low under the person's own threshold",
      { free: 40 * GB, warnBelow: 50 * GB },
      true,
      undefined,
    ],
    ["hidden and unchanged", { free: 8 * GB, hiddenAt: 8 * GB }, false, 8 * GB],
    ["hidden, lower but not halved", { free: 4.5 * GB, hiddenAt: 8 * GB }, false, 8 * GB],
    ["hidden, more free but still low", { free: 12 * GB, hiddenAt: 8 * GB }, false, 8 * GB],
    ["hidden, then halved", { free: 3.9 * GB, hiddenAt: 8 * GB }, true, undefined],
    ["hidden at 3 GB, then full", { free: 1.9 * GB, hiddenAt: 3 * GB }, true, undefined],
    ["hidden while full", { free: 1.5 * GB, hiddenAt: 1.5 * GB }, false, 1.5 * GB],
    ["hidden while full, then halved", { free: 0.7 * GB, hiddenAt: 1.5 * GB }, true, undefined],
    ["hidden, then calm: forgotten", { free: 25 * GB, hiddenAt: 8 * GB }, false, undefined],
    [
      "hidden, then calm under a lower threshold",
      { free: 8 * GB, warnBelow: 5 * GB, hiddenAt: 8 * GB },
      false,
      undefined,
    ],
  ])("%s", (_case, disk, shown, kept) => {
    expect(noticeShown(disk)).toBe(shown);
    expect(hideKept(disk)).toBe(kept);
  });
});

describe("decideAutoPrepare", () => {
  const fresh: AutoPrepareState = { enabled: true, triggeredAtFree: null, triggeredAtMs: null };
  const nowMs = 1_700_000_000_000;

  it("prepares once when enabled, below warnBelow, above FULL_BELOW, and no Disk Cell is open", () => {
    expect(
      decideAutoPrepare({
        state: fresh,
        free: 15 * GB,
        warnBelow: 20 * GB,
        hasOpenDiskCell: false,
        nowMs,
      }),
    ).toEqual({ action: "prepare" });
  });

  it("never prepares when disabled, full, calm, or an open Disk Cell already exists", () => {
    expect(
      decideAutoPrepare({
        state: { ...fresh, enabled: false },
        free: 10 * GB,
        hasOpenDiskCell: false,
        nowMs,
      }),
    ).toEqual({ action: "noop" });
    expect(
      decideAutoPrepare({
        state: fresh,
        free: 1.5 * GB,
        hasOpenDiskCell: false,
        nowMs,
      }),
    ).toEqual({ action: "noop" });
    expect(
      decideAutoPrepare({
        state: fresh,
        free: 21 * GB,
        warnBelow: 20 * GB,
        hasOpenDiskCell: false,
        nowMs,
      }),
    ).toEqual({ action: "noop" });
    expect(
      decideAutoPrepare({
        state: fresh,
        free: 10 * GB,
        hasOpenDiskCell: true,
        nowMs,
      }),
    ).toEqual({ action: "noop" });
  });

  it("enforces hysteresis and cooldown before preparing again", () => {
    const triggered: AutoPrepareState = {
      enabled: true,
      triggeredAtFree: 15 * GB,
      triggeredAtMs: nowMs,
    };
    // Still low: do not re-trigger.
    expect(
      decideAutoPrepare({
        state: triggered,
        free: 12 * GB,
        warnBelow: 20 * GB,
        hasOpenDiskCell: false,
        nowMs: nowMs + AUTO_PREPARE_COOLDOWN_MS + 1,
      }),
    ).toEqual({ action: "noop" });
    // Slightly above threshold (22 GB < 25 GB hysteresis): do not reset yet.
    expect(
      decideAutoPrepare({
        state: triggered,
        free: 22 * GB,
        warnBelow: 20 * GB,
        hasOpenDiskCell: false,
        nowMs,
      }),
    ).toEqual({ action: "noop" });
    // Recovered cleanly above 1.25x (25 GB): reset incident.
    expect(
      decideAutoPrepare({
        state: triggered,
        free: 25 * GB,
        warnBelow: 20 * GB,
        hasOpenDiskCell: false,
        nowMs,
      }),
    ).toEqual({ action: "reset" });
    // After reset, still inside 24h cooldown: do not re-trigger.
    expect(
      decideAutoPrepare({
        state: { enabled: true, triggeredAtFree: null, triggeredAtMs: nowMs },
        free: 12 * GB,
        warnBelow: 20 * GB,
        hasOpenDiskCell: false,
        nowMs: nowMs + AUTO_PREPARE_COOLDOWN_MS - 1_000,
      }),
    ).toEqual({ action: "noop" });
    // Past cooldown after recovery: prepare again.
    expect(
      decideAutoPrepare({
        state: { enabled: true, triggeredAtFree: null, triggeredAtMs: nowMs },
        free: 12 * GB,
        warnBelow: 20 * GB,
        hasOpenDiskCell: false,
        nowMs: nowMs + AUTO_PREPARE_COOLDOWN_MS + 1_000,
      }),
    ).toEqual({ action: "prepare" });
  });
});
