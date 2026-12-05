/**
 * Usage › Devices in words: one copy for the Mac and the phone, so both say the same of the same
 * figures (`stemcells/devices/devices.ts`).
 */

export const DEVICES_TAB = "Devices";

/** The figure under the headline share: how many messages the window holds. */
export const sentLine = (total: number, locale?: string): string =>
  total === 1 ? "of 1 message you sent" : `of ${total.toLocaleString(locale)} messages you sent`;

export const NOTHING_SENT = "No messages sent in this period.";

export const COULD_NOT_READ = "Couldn't read the messages you sent.";

export const CHART_LABEL = "Share of messages by device, per day";

/** A device's line: its messages and their share of the window. */
export const deviceCount = (count: number, locale?: string): string =>
  count === 1 ? "1 message" : `${count.toLocaleString(locale)} messages`;

export const percentOf = (count: number, total: number): string =>
  total === 0 ? "0%" : `${Math.round((count / total) * 100)}%`;

/** What counts, and how the devices before `heardSince` were told. */
export const footnote = (heardSince: string | null, locale?: string): string => {
  const counted =
    "Counts the messages you type and send. Mail between Cells, schedules, guests and messages the app sends on its own aren't counted.";
  if (heardSince === null) return counted;
  const since = new Date(heardSince).toLocaleDateString(locale, { month: "short", day: "numeric" });
  return `${counted} Devices are recorded as you send from ${since}; earlier ones are worked out from where each message came from.`;
};
