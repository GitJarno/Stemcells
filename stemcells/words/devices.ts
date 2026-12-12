// oxlint-disable effecttsgo/global-date -- Time labels use the device calendar across clients.
/**
 * Usage › Devices in words: one copy for the Mac and the phone, so both say the same of the same
 * figures (`stemcells/devices/devices.ts`).
 */

import type { DevicesSummary } from "../devices/devices.ts";
import { isHourlySummary, kindSplitOf } from "../devices/view.ts";

export const DEVICES_TAB = "Devices";

export const MESSAGES_SENT = "Messages sent";

export const DAILY_MESSAGES = "Daily messages";

export const HOURLY_MESSAGES = "Hourly messages";

export const NOTHING_SENT = "No messages sent in this period.";

export const COULD_NOT_READ = "Couldn't read the messages you sent.";

export const CHART_LABEL = "Messages sent by device";

export const deviceCount = (count: number, locale?: string): string =>
  count === 1 ? "1 message" : `${count.toLocaleString(locale)} messages`;

export const percentOf = (count: number, total: number): string => {
  if (total === 0 || count === 0) return "0%";
  const rounded = Math.round((count / total) * 100);
  return rounded === 0 ? "<1%" : `${rounded}%`;
};

export const perDayLabel = (count: number, days: number, locale?: string): string => {
  if (days <= 0 || count <= 0) return "0/day";
  const average = count / days;
  const rounded = Math.round(average);
  return rounded === 0 ? "<1/day" : `${rounded.toLocaleString(locale)}/day`;
};

/** Concise subtitle beneath the hero message count on the scorecard. */
export function scorecardSubtitle(summary: DevicesSummary, locale?: string): string {
  const hourly = isHourlySummary(summary);
  const count = summary.devices.length;
  const split = kindSplitOf(summary);
  const bothKinds = split.mobile > 0 && split.computer > 0;

  if (hourly) {
    if (bothKinds) return `${split.mobilePercent}% from mobile · ${count} devices`;
    if (count === 1) return `All from ${summary.devices[0]!.name}`;
    return `Across ${count} devices`;
  }

  const pace = perDayLabel(summary.total, summary.days.length, locale);
  if (bothKinds) return `${pace} · ${split.mobilePercent}% from mobile`;
  if (count === 1) return `${pace} · ${summary.devices[0]!.name}`;
  return `${pace} · ${count} devices`;
}

/** Secondary line on each device's breakdown row. */
export function deviceMeta(
  count: number,
  total: number,
  days: number,
  hourly: boolean,
  locale?: string,
): string {
  const share = `${percentOf(count, total)} of messages`;
  if (hourly || days <= 1) return share;
  return `${share} · ${perDayLabel(count, days, locale)}`;
}

/** What counts, and how the devices before `heardSince` were told. */
export const footnote = (heardSince: string | null, locale?: string): string => {
  const counted =
    "Counts the messages you type and send. Mail between Cells, schedules, guests and messages the app sends on its own aren't counted.";
  if (heardSince === null) return counted;
  const since = new Date(heardSince).toLocaleDateString(locale, { month: "short", day: "numeric" });
  return `${counted} Devices are recorded as you send from ${since}; earlier ones are worked out from where each message came from.`;
};
