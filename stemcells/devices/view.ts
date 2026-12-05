// What Usage › Devices draws from a summary, alike on the Mac and the phone: each device's colour,
// the headline, and each day's shares. Pure, and Hermes-safe (no ES2023 array methods): the phone
// runs it too.

import type { DeviceKind, DevicesSummary, DeviceTotal } from "./devices.ts";

/**
 * A device's colour as a role, which each app maps to its own tokens. Computers are ink; each
 * phone a hue, given in name order so a device keeps its colour whatever the period.
 */
export type DeviceTone = "ink" | "blue" | "orange" | "purple" | "muted";

const HUES: ReadonlyArray<DeviceTone> = ["blue", "orange", "purple"];

export function tonesOf(
  devices: ReadonlyArray<{ readonly name: string; readonly kind: DeviceKind }>,
) {
  const tones = new Map<string, DeviceTone>();
  const phones = devices
    .filter((device) => device.kind === "mobile")
    .map((device) => device.name)
    .sort((a, b) => a.localeCompare(b));
  phones.forEach((name, index) => tones.set(name, HUES[index] ?? "muted"));
  for (const device of devices) if (!tones.has(device.name)) tones.set(device.name, "ink");
  return tones;
}

export interface Headline {
  /** The device that sent the most in the window. */
  readonly device: DeviceTotal;
  /** Its share, a whole percent. */
  readonly percent: number;
}

export function headlineOf(summary: DevicesSummary): Headline | null {
  const top = summary.devices[0];
  if (!top || summary.total === 0) return null;
  return { device: top, percent: Math.round((top.count / summary.total) * 100) };
}

export interface DaySlice {
  readonly name: string;
  readonly count: number;
  /** Its share of the day, 0 to 1. */
  readonly share: number;
}

export interface DayColumn {
  readonly day: string;
  readonly total: number;
  /** In the window's device order (most first), devices with none that day left out. */
  readonly slices: ReadonlyArray<DaySlice>;
}

/** Each day's shares, the window's busiest device first, so the bars stack alike day to day. */
export function columnsOf(summary: DevicesSummary): ReadonlyArray<DayColumn> {
  const order = summary.devices.map((device) => device.name);
  return summary.days.map(({ day, counts }) => {
    const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
    const slices = order
      .filter((name) => (counts[name] ?? 0) > 0)
      .map((name) => ({ name, count: counts[name]!, share: counts[name]! / total }));
    return { day, total, slices };
  });
}
