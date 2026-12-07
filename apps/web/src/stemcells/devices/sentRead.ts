// Usage › Devices as this window holds it (`GET /api/stemcells/devices`): the messages the person
// sent over the page's period, by device, read as the page opens on a period and again on its
// refresh. One store, so a summary read before stays on screen, dimmed, while the next is read.

import { useEffect, useSyncExternalStore } from "react";

import type { DevicesSummary } from "../../../../../stemcells/devices/devices.ts";
import { getFromPrimary } from "../upstream/disk";

const PATH = "/api/stemcells/devices";

export interface HeldSent {
  /** The period last asked for, in days; 0 before the first read. */
  readonly days: number;
  /** The last summary the server gave, and the period it is of. */
  readonly summary: DevicesSummary | null;
  readonly of: number;
  readonly reading: boolean;
  /** The last read of `days` failed. */
  readonly failed: boolean;
}

export type ShownSent =
  | { readonly status: "loading" }
  | { readonly status: "failed" }
  | { readonly status: "shown"; readonly summary: DevicesSummary; readonly dim: boolean };

/**
 * What the page shows for `days`: its summary, dimmed while it is read again; another period's,
 * dimmed, until this one answers; never another period's once this one failed. A refresh that
 * fails keeps the summary it had.
 */
export function shownOf(held: HeldSent, days: number): ShownSent {
  const asked = held.days === days;
  if (held.summary !== null && held.of === days) {
    return { status: "shown", summary: held.summary, dim: asked && held.reading };
  }
  if (asked && held.failed) return { status: "failed" };
  if (held.summary !== null) return { status: "shown", summary: held.summary, dim: true };
  return { status: "loading" };
}

let held: HeldSent = { days: 0, summary: null, of: 0, reading: false, failed: false };
let latest = 0;
const listeners = new Set<() => void>();

function hold(next: Partial<HeldSent>): void {
  held = { ...held, ...next };
  for (const listener of listeners) listener();
}

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

/** Reads `days` days up to today in this browser's time zone; only the latest read is taken. */
export function readSent(days: number): Promise<void> {
  latest += 1;
  const ticket = latest;
  hold({ days, reading: true, failed: false });
  const params: Record<string, string> =
    days === 1
      ? { days: "1", tz: timeZone(), resolution: "hour" }
      : { days: String(days), tz: timeZone() };
  return getFromPrimary(PATH, params)
    .then(async (response) => {
      if (!response.ok) throw new Error(`Devices answered ${response.status}`);
      return (await response.json()) as DevicesSummary;
    })
    .then(
      (summary) => {
        if (ticket === latest) hold({ summary, of: days, reading: false });
      },
      () => {
        if (ticket === latest) hold({ reading: false, failed: true });
      },
    );
}

/** Reads `days` unless that read is already out (a page mounted twice asks once). */
export function askSent(days: number): void {
  if (held.reading && held.days === days) return;
  void readSent(days);
}

/** The Usage page's refresh on its Devices tab: the period on show, read again. */
export function refreshDevices(): void {
  if (held.days > 0) void readSent(held.days);
}

export const heldSent = (): HeldSent => held;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useSent(days: number): ShownSent {
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Reads the period from the primary server as the page opens on it or the person picks another.
  useEffect(() => askSent(days), [days]);
  return shownOf(useSyncExternalStore(subscribe, heldSent), days);
}
