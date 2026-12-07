// Usage › Devices' figures, read from each machine's own server (`GET /api/stemcells/devices`) and
// added up: a message is kept by the machine whose Cell it went to, so the person's messages are
// every machine's together.

import { askMachine } from "../upstream/machines";
import type { DeviceHour, DevicesSummary, DeviceTotal } from "./kit";

const PATH = "/api/stemcells/devices";

/**
 * The messages sent over the last `days` days in `timeZone` (or rolling 24 hours when `days === 1`),
 * from each of `environmentIds` that answers; null when none does (out of reach, reached only
 * through T3's relay, or a server without the endpoint).
 */
export async function readDevices(
  environmentIds: readonly string[],
  days: number,
  timeZone: string,
  ask: typeof askMachine = askMachine,
): Promise<DevicesSummary | null> {
  const resolution = days === 1 ? "&resolution=hour" : "";
  const path = `${PATH}?days=${days}&tz=${encodeURIComponent(timeZone)}${resolution}`;
  const answers = await Promise.all(
    environmentIds.map(async (environmentId) => {
      try {
        const answer = await ask(environmentId, path);
        return answer?.ok ? ((await answer.json()) as DevicesSummary) : null;
      } catch {
        return null;
      }
    }),
  );
  const read = answers.filter((answer): answer is DevicesSummary => answer !== null);
  return read.length === 0 ? null : together(read);
}

const earliest = (values: ReadonlyArray<string | null>): string | null =>
  values.reduce<string | null>(
    (first, value) => (value !== null && (first === null || value < first) ? value : first),
    null,
  );

/** Machines' summaries as one: each day's, hour's and device's messages summed by name. */
function together(summaries: readonly DevicesSummary[]): DevicesSummary {
  if (summaries.length === 1) return summaries[0]!;
  const byDay = new Map<string, Record<string, number>>();
  const byHour = new Map<string, Record<string, number>>();
  const allHourly = summaries.every(
    (summary) => summary.hours !== undefined && summary.hours.length > 0,
  );
  const totals = new Map<string, DeviceTotal>();
  for (const summary of summaries) {
    for (const { day, counts } of summary.days) {
      const into = byDay.get(day) ?? {};
      for (const [name, count] of Object.entries(counts)) into[name] = (into[name] ?? 0) + count;
      byDay.set(day, into);
    }
    if (allHourly && summary.hours !== undefined) {
      for (const { hourStart, counts } of summary.hours) {
        const into = byHour.get(hourStart) ?? {};
        for (const [name, count] of Object.entries(counts)) into[name] = (into[name] ?? 0) + count;
        byHour.set(hourStart, into);
      }
    }
    for (const device of summary.devices) {
      const was = totals.get(device.name);
      totals.set(device.name, { ...device, count: (was?.count ?? 0) + device.count });
    }
  }
  const hours: readonly DeviceHour[] | undefined = allHourly
    ? [...byHour.keys()].sort().map((hourStart) => ({ hourStart, counts: byHour.get(hourStart)! }))
    : undefined;
  return {
    days: [...byDay.keys()].sort().map((day) => ({ day, counts: byDay.get(day)! })),
    ...(hours === undefined ? {} : { hours }),
    devices: [...totals.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    total: summaries.reduce((sum, summary) => sum + summary.total, 0),
    heardSince: earliest(summaries.map((summary) => summary.heardSince)),
    firstDay: earliest(summaries.map((summary) => summary.firstDay)),
  };
}
