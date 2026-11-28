// What the Machines face and its list say of a machine, apart from how they draw
// it. Pure.

import { chargeWords } from "../../../../../stemcells/words/battery.ts";
import { CONNECTING, NOT_CONNECTED } from "../../../../../stemcells/words/machines.ts";
import type { MachineBattery } from "../battery/marks";
import type { DiskPressure } from "../disk/kit";

/** The dot on the face's corner: the most pressing of the machines' disks, null while all have room. */
export function worstPressure(pressures: ReadonlyArray<DiskPressure>): "soon" | "now" | null {
  if (pressures.includes("now")) return "now";
  return pressures.includes("soon") ? "soon" : null;
}

/**
 * A machine's line in the list: its charge as the menu's row said it, a quiet one with how long
 * ago it was heard; with no charge heard, nothing while it is in reach (a desktop has none, and an
 * older server says none), else that the phone can't reach it.
 */
export function machineLine(
  battery: MachineBattery | undefined,
  connection: "connected" | "connecting" | "offline",
  now: number,
): string {
  if (battery !== undefined) {
    return chargeWords(battery, battery.away ? Math.max(0, now - battery.heardAt) / 60_000 : null);
  }
  if (connection === "connected") return "";
  return connection === "connecting" ? CONNECTING : NOT_CONNECTED;
}

/** How much of a drive's bar is filled: what is used of it, from 0 to 1. */
export function usedShare(drive: { readonly total: number; readonly free: number }): number {
  if (drive.total <= 0) return 0;
  return Math.min(1, Math.max(0, (drive.total - drive.free) / drive.total));
}

/**
 * The list's order: the machine the face leads with, then the others the phone hears, then the
 * ones it can't reach; as they came (by name) within each.
 */
export function inListOrder<T extends { readonly id: string }>(
  machines: ReadonlyArray<T>,
  lead: string | null,
  heard: (id: string) => boolean,
): ReadonlyArray<T> {
  const rank = (machine: T) => (machine.id === lead ? 0 : heard(machine.id) ? 1 : 2);
  return machines
    .map((machine, at) => ({ machine, at }))
    .sort((a, b) => rank(a.machine) - rank(b.machine) || a.at - b.at)
    .map(({ machine }) => machine);
}
