// The messages the person sent, by the device they sent them from: the rules the server keeps
// them by (`apps/server/src/stemcells/devices`) and the summary Usage › Devices draws on the Mac
// and the phone. A message counts when the person typed and sent it from one of their apps; what
// Cells, schedules, guests and the apps themselves send never does.

/** A device the server heard from: the part of a client's own account of itself we keep. */
export interface ClientProps {
  readonly surface?: unknown;
  readonly clientOs?: unknown;
  readonly clientDeviceType?: unknown;
  readonly deviceModel?: unknown;
}

/** A computer (the Mac app, or a browser on a computer) or a phone or tablet. */
export type DeviceKind = "computer" | "mobile";

export interface HeardDevice {
  /** As the person would name it: the phone's model ("iPhone 16"), else its kind of machine. */
  readonly device: string;
  readonly kind: DeviceKind;
  readonly surface: "desktop" | "web" | "mobile";
}

const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() !== "" ? value.trim() : null;

const COMPUTERS: Record<string, string> = {
  macOS: "Mac",
  Windows: "Windows PC",
  Linux: "Linux PC",
  ChromeOS: "Chromebook",
};

/**
 * The device a client said it is when it connected; null for one that isn't a person's app (the
 * `t3` command line) or said nothing of where it runs.
 */
export function deviceOf(props: ClientProps): HeardDevice | null {
  const surface = props.surface;
  if (surface !== "desktop" && surface !== "web" && surface !== "mobile") return null;
  const os = text(props.clientOs);
  const type = text(props.clientDeviceType);
  const handheld = surface === "mobile" || type === "phone" || type === "tablet";
  if (!handheld) {
    return { device: (os && COMPUTERS[os]) ?? "Computer", kind: "computer", surface };
  }
  const model = surface === "mobile" ? text(props.deviceModel) : null;
  const tablet = type === "tablet";
  const fallback =
    os === "Android" ? (tablet ? "Android tablet" : "Android phone") : tablet ? "iPad" : "iPhone";
  return { device: model ?? fallback, kind: "mobile", surface };
}

/** What a sent message carries that says something other than the person's typing sent it. */
export interface MessageMarks {
  readonly createdBy?: unknown;
  readonly notification?: unknown;
  readonly scheduledTaskId?: unknown;
  readonly senderThreadId?: unknown;
  readonly linkedSender?: unknown;
  readonly guestMessageId?: unknown;
  readonly delegatedCompletion?: unknown;
  readonly idleCompaction?: unknown;
  readonly restartContinuationOfRunId?: unknown;
  readonly usageLimitContinuationOfRunId?: unknown;
  readonly usageLimitRecoveryRequestId?: unknown;
  readonly context?: unknown;
}

const AUTOMATIC: ReadonlyArray<keyof MessageMarks> = [
  // An app's own notice, a schedule, another Cell's mail, a linked machine's agent, a guest.
  "notification",
  "scheduledTaskId",
  "senderThreadId",
  "linkedSender",
  "guestMessageId",
  // Work the app sends on its own: a delegate's report, a compaction, a resend after a restart
  // or a usage limit.
  "delegatedCompletion",
  "idleCompaction",
  "restartContinuationOfRunId",
  "usageLimitContinuationOfRunId",
  "usageLimitRecoveryRequestId",
];

/** Whether the person typed and sent this message, rather than a Cell, a guest or the app. */
export function isPersons(message: MessageMarks): boolean {
  if (message.createdBy !== undefined && message.createdBy !== "user") return false;
  if (AUTOMATIC.some((mark) => message[mark] !== undefined && message[mark] !== null)) return false;
  const context = message.context;
  // A guest's message the person let through carries the guest's name in its context.
  return !(typeof context === "object" && context !== null && "guest" in context && context.guest);
}

/** A sent message as the server keeps it. */
export interface SentRow {
  /** ISO time it was sent. */
  readonly at: string;
  /** The device the server heard it from; null for one read back from before it listened. */
  readonly device: string | null;
  readonly kind: DeviceKind;
}

/**
 * The person's own names for the devices of a time before the server heard any: messages of
 * `kind` sent before `until` came from `device` (`<state>/stemcells/devices.json`, `earlier`).
 */
export interface EarlierDevice {
  readonly kind: DeviceKind;
  readonly until: string;
  readonly device: string;
}

const KIND_NAMES: Record<DeviceKind, string> = { computer: "Computer", mobile: "Phone" };

/**
 * The name of the device a message came from. One heard from is named as it said. One from
 * before is named by the earliest of the person's `earlier` entries it falls before, else by the
 * one device of its kind the server has heard (it can only be that one), else by its kind.
 */
export function namerOf(
  heard: ReadonlyMap<DeviceKind, ReadonlySet<string>>,
  earlier: ReadonlyArray<EarlierDevice>,
): (row: SentRow) => string {
  const eras = earlier
    .map((era) => ({ ...era, ms: Date.parse(era.until) }))
    .filter((era) => Number.isFinite(era.ms))
    .slice()
    .sort((a, b) => a.ms - b.ms);
  return (row) => {
    if (row.device !== null) return row.device;
    const at = Date.parse(row.at);
    const era = eras.find((each) => each.kind === row.kind && at < each.ms);
    if (era) return era.device;
    const only = heard.get(row.kind);
    return only?.size === 1 ? [...only][0]! : KIND_NAMES[row.kind];
  };
}

export interface DeviceTotal {
  readonly name: string;
  readonly kind: DeviceKind;
  readonly count: number;
}

export interface DeviceDay {
  /** The day in the asker's time zone, `YYYY-MM-DD`. */
  readonly day: string;
  /** Messages sent that day, by device name. */
  readonly counts: Readonly<Record<string, number>>;
}

/** `GET /api/stemcells/devices`, as the server sends it. */
export interface DevicesSummary {
  /** Every day of the window, oldest first, empty days too. */
  readonly days: ReadonlyArray<DeviceDay>;
  /** Each device's messages in the window, most first. */
  readonly devices: ReadonlyArray<DeviceTotal>;
  readonly total: number;
  /** When the server began hearing devices; before it, devices are named after the fact. */
  readonly heardSince: string | null;
  /** The first day any message is kept for. */
  readonly firstDay: string | null;
}

const dayFormats = new Map<string, Intl.DateTimeFormat>();

/** `YYYY-MM-DD` of `ms` in `timeZone`. */
export function dayIn(ms: number, timeZone: string): string {
  let format = dayFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    dayFormats.set(timeZone, format);
  }
  return format.format(ms);
}

/** Whether `timeZone` is one this runtime knows. */
export function isTimeZone(timeZone: string): boolean {
  try {
    dayIn(0, timeZone);
    return true;
  } catch {
    return false;
  }
}

/** The `days` days up to and including today in `timeZone`, oldest first. */
function windowDays(days: number, now: number, timeZone: string): string[] {
  const out: string[] = [];
  // Noon-to-noon steps of a day land on each calendar day once, whatever the clocks do.
  const today = dayIn(now, timeZone);
  let cursor = Date.parse(`${today}T12:00:00Z`);
  for (let i = 0; i < days; i++, cursor -= 86_400_000) out.push(dayIn(cursor, "UTC"));
  return out.reverse();
}

export function summarize(input: {
  readonly rows: ReadonlyArray<SentRow>;
  readonly name: (row: SentRow) => string;
  readonly days: number;
  readonly now: number;
  readonly timeZone: string;
  readonly heardSince: string | null;
  readonly firstAt: string | null;
}): DevicesSummary {
  const days = windowDays(input.days, input.now, input.timeZone);
  const byDay = new Map(days.map((day) => [day, new Map<string, number>()]));
  const totals = new Map<string, DeviceTotal>();
  let total = 0;
  for (const row of input.rows) {
    const counts = byDay.get(dayIn(Date.parse(row.at), input.timeZone));
    if (!counts) continue;
    const name = input.name(row);
    counts.set(name, (counts.get(name) ?? 0) + 1);
    const was = totals.get(name);
    totals.set(name, { name, kind: row.kind, count: (was?.count ?? 0) + 1 });
    total++;
  }
  return {
    days: days.map((day) => ({ day, counts: Object.fromEntries(byDay.get(day)!) })),
    devices: [...totals.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    total,
    heardSince: input.heardSince,
    firstDay: input.firstAt === null ? null : dayIn(Date.parse(input.firstAt), input.timeZone),
  };
}
