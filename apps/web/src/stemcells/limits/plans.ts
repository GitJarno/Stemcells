/**
 * Each plan's limits as the rail's ring, its hover and the Usage page show them: a plan is an
 * account, with a session window (5h) and a long one (7d, else a month), each read for what is
 * left, when it resets and whether the pace so far runs it out first.
 */
import {
  type ChatWork,
  type InstanceKey,
  type LimitAccount,
  type LimitWindow,
  paceOf,
} from "../upstream/limitAccounts";
import { renewalWords } from "./renewal";

const MINUTE = 60_000;

/** Fine; short (a tenth or less left, or the pace runs out before the reset); out. */
export type PlanTone = "fine" | "short" | "out";

/**
 * Spending against an even pace, in upstream's band (`paceOf`, 5 points either way): ahead runs
 * the window out before its reset, under lasts to it.
 */
export type Pace = "ahead" | "on" | "under";

const SEVERITY: Readonly<Record<PlanTone, number>> = { fine: 0, short: 1, out: 2 };

export interface WindowReading {
  /** Percent left, 0 to 100. */
  readonly left: number;
  /** When it refills, epoch ms; null when unknown or not yet started. */
  readonly resetsAt: number | null;
  /** When the pace so far empties it, if before the reset; epoch ms. */
  readonly runsOutAt: number | null;
  /** The percent an even pace would have left by now; null without a clock. */
  readonly evenLeft: number | null;
  /** Its pace, once a tenth of it has passed; null before, or without a clock. */
  readonly pace: Pace | null;
  readonly tone: PlanTone;
  /** A narrower window's say ("Fable 9%"), or "month" for a month standing in for the week. */
  readonly note: string | null;
  /** Whether it stops only some models (a model's own week), not the whole plan. */
  readonly scoped: boolean;
}

/** One line of a plan's card: the plan's own session and week, then each model's own window. */
export interface PlanRow {
  /** "Session", "Week", "Month", or a model's window by its scope: "Fable", "Go · Week". */
  readonly label: string;
  readonly reading: WindowReading;
}

export interface PlanReading {
  readonly account: LimitAccount;
  /** The person's name for the plan, else its masked email, else its tier. */
  readonly name: string;
  /** Whether `name` is one the person gave. */
  readonly named: boolean;
  /** Chats working on it now. */
  readonly working: number;
  readonly session: WindowReading | null;
  readonly long: WindowReading | null;
  readonly tone: PlanTone;
  /** What the card lists, in order. */
  readonly rows: ReadonlyArray<PlanRow>;
  /** "Renews Dec 29", where its machine knows; null else. */
  readonly renews: string | null;
}

/** "someone@example.com" → "so…@example.com": enough to tell plans apart, not to read it out. */
export function maskedEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at <= 0) return `${email.slice(0, 2)}…`;
  return `${email.slice(0, Math.min(2, at))}…${email.slice(at)}`;
}

/** An instance's name that only repeats its provider's ("Claude") names no plan. */
const DEFAULT_NAMES = /^(claude|claude code|codex|antigravity|gemini|cursor)$/i;

function nameOf(account: LimitAccount, providerName: string): { name: string; named: boolean } {
  const given = account.displayName?.trim();
  if (given && !DEFAULT_NAMES.test(given) && given.toLowerCase() !== providerName.toLowerCase()) {
    return { name: given, named: true };
  }
  if (account.email) return { name: maskedEmail(account.email.trim()), named: false };
  return { name: account.plan ?? providerName, named: false };
}

/** The muted words beside a plan's name: its tier when that isn't the name, and when it renews. */
export function planMeta(plan: PlanReading): string | null {
  const { plan: tier } = plan.account;
  const words = [tier && tier !== plan.name ? tier : null, plan.renews].filter(
    (each) => each !== null,
  );
  return words.length === 0 ? null : words.join(" · ");
}

const KIND_WORDS = /^(weekly|session|5-hour|5h|monthly|quota|subscription)$/i;

/** The part of a window's label that isn't its length: "Weekly · Fable" → "Fable". */
function scopeOf(label: string): string | null {
  const scope = label
    .split(" · ")
    .filter((part) => !KIND_WORDS.test(part.trim()))
    .join(" · ")
    .trim();
  return scope === "" ? null : scope;
}

function resetMillis(window: LimitWindow): number | null {
  if (window.resetsAt === undefined) return null;
  const at = Date.parse(window.resetsAt);
  return Number.isFinite(at) ? at : null;
}

/**
 * One window now. Its pace is judged once a tenth of it has passed: earlier, a burst reads as a
 * trend. Ahead of an even pace, its own average since it opened (used over elapsed, at the
 * reading) says when it runs out.
 */
export function readWindow(
  window: LimitWindow,
  checkedAt: number,
  now: number,
  scope: string | null = null,
): WindowReading {
  const note = scope;
  const scoped = scope !== null;
  const resetsAt = resetMillis(window);
  // A window past its reset has refilled, whatever the last reading said.
  if (resetsAt !== null && resetsAt <= now) {
    return {
      left: 100,
      resetsAt: null,
      runsOutAt: null,
      evenLeft: null,
      pace: null,
      tone: "fine",
      note,
      scoped,
    };
  }
  const used = Math.max(0, Math.min(100, window.usedPercent));
  const left = Math.round(100 - used);
  const length = (window.windowDurationMins ?? 0) * MINUTE;
  let runsOutAt: number | null = null;
  let evenLeft: number | null = null;
  let pace: Pace | null = null;
  if (resetsAt !== null && length > 0) {
    evenLeft = Math.round(Math.max(0, Math.min(1, (resetsAt - now) / length)) * 100);
    const elapsed = length - (resetsAt - checkedAt);
    if (used < 100 && elapsed >= length / 10) {
      pace = paceOf(window, now);
      if (pace === "ahead") {
        const at = checkedAt + ((100 - used) / used) * elapsed;
        if (at < resetsAt) runsOutAt = Math.max(at, now);
      }
    }
  }
  return { left, resetsAt, runsOutAt, evenLeft, pace, tone: toneOf(left, runsOutAt), note, scoped };
}

function toneOf(left: number, runsOutAt: number | null): PlanTone {
  return left <= 0 ? "out" : runsOutAt !== null || left <= 10 ? "short" : "fine";
}

/** The worst off, then the least left. */
function tightest(readings: ReadonlyArray<WindowReading>): WindowReading | null {
  let best: WindowReading | null = null;
  for (const reading of readings) {
    if (
      best === null ||
      SEVERITY[reading.tone] > SEVERITY[best.tone] ||
      (reading.tone === best.tone && reading.left < best.left)
    ) {
      best = reading;
    }
  }
  return best;
}

function worse(left: PlanTone, right: PlanTone): PlanTone {
  return SEVERITY[right] > SEVERITY[left] ? right : left;
}

/**
 * A plan's windows of one kind as one reading: the plan's own (unscoped, or the only one). A
 * model's window ("Weekly · Fable") stops that model, not the plan: running short it only marks
 * the reading short and names itself ("Fable 9%"). With only scoped windows (Antigravity's
 * families, Cursor's pools), the tightest stands in, short at worst, never out.
 */
function windowOfKind(
  windows: ReadonlyArray<LimitWindow>,
  checkedAt: number,
  now: number,
): WindowReading | null {
  const ownWindows =
    windows.length === 1 ? windows : windows.filter((window) => scopeOf(window.label) === null);
  const own = tightest(ownWindows.map((window) => readWindow(window, checkedAt, now)));
  const narrow = tightest(
    windows
      .filter((window) => !ownWindows.includes(window))
      .map((window) => readWindow(window, checkedAt, now, scopeOf(window.label))),
  );
  if (own === null) {
    return narrow === null ? null : { ...narrow, tone: capped(narrow.tone) };
  }
  if (narrow === null || narrow.tone === "fine") return own;
  return { ...own, tone: worse(own.tone, "short"), note: `${narrow.note} ${narrow.left}%` };
}

function capped(tone: PlanTone): PlanTone {
  return tone === "out" ? "short" : tone;
}

export function readPlan(
  account: LimitAccount,
  working: number,
  providerName: string,
  now: number,
  renewsAt: number | null = null,
): PlanReading {
  const checkedAt = Date.parse(account.limits.checkedAt);
  const read = Number.isFinite(checkedAt) ? checkedAt : now;
  const ofKind = (kind: LimitWindow["kind"]) =>
    account.limits.windows.filter((window) => window.kind === kind);
  const weekly = ofKind("weekly");
  const monthly = ofKind("monthly");
  // A plan with a week has the month as a spending cap beside it, not its limit.
  const longKind =
    weekly.length > 0
      ? { windows: weekly, label: "Week" }
      : monthly.length > 0
        ? { windows: monthly, label: "Month" }
        : { windows: ofKind("other"), label: "Limit" };
  const long =
    longKind.label === "Month"
      ? withNote(windowOfKind(monthly, read, now), "month")
      : windowOfKind(longKind.windows, read, now);
  let session = windowOfKind(ofKind("session"), read, now);
  // A spent week blocks the session too, whatever it has left, until the week resets.
  if (session !== null && long !== null && long.tone === "out" && !long.scoped) {
    session = {
      ...session,
      left: 0,
      tone: "out",
      runsOutAt: null,
      evenLeft: null,
      pace: null,
      resetsAt:
        session.tone === "out" && session.resetsAt !== null && long.resetsAt !== null
          ? Math.max(session.resetsAt, long.resetsAt)
          : long.resetsAt,
    };
  }
  return {
    account,
    ...nameOf(account, providerName),
    working,
    session,
    long,
    tone: worse(session?.tone ?? "fine", long?.tone ?? "fine"),
    rows: rowsOf(
      [{ windows: ofKind("session"), label: "Session" }, longKind],
      [session, long],
      read,
      now,
    ),
    renews: renewsAt === null ? null : renewalWords(renewsAt, now),
  };
}

const KIND_LABEL: Readonly<Record<LimitWindow["kind"], string>> = {
  session: "Session",
  weekly: "Week",
  monthly: "Month",
  other: "Limit",
};

/** The windows a plan's own reading of one kind is made of: the unscoped ones, or the only one. */
function ownWindowsOf(windows: ReadonlyArray<LimitWindow>): ReadonlyArray<LimitWindow> {
  return windows.length === 1
    ? windows
    : windows.filter((window) => scopeOf(window.label) === null);
}

/**
 * The card's rows: the plan's own session and long window, then every model's window of those
 * kinds by its scope, with its length once a scope has more than one ("Go · Week").
 */
function rowsOf(
  kinds: ReadonlyArray<{ readonly windows: ReadonlyArray<LimitWindow>; readonly label: string }>,
  own: ReadonlyArray<WindowReading | null>,
  checkedAt: number,
  now: number,
): ReadonlyArray<PlanRow> {
  const rows: PlanRow[] = [];
  const scoped: Array<{ window: LimitWindow; scope: string }> = [];
  kinds.forEach((kind, index) => {
    const reading = own[index] ?? null;
    const ownWindows = ownWindowsOf(kind.windows);
    if (reading !== null && !reading.scoped && ownWindows.length > 0) {
      // A model running short has its own row, so the plan's row reads only its own window.
      rows.push({
        label: kind.label,
        reading: { ...reading, tone: toneOf(reading.left, reading.runsOutAt), note: null },
      });
    }
    for (const window of kind.windows) {
      const scope = scopeOf(window.label);
      if (scope !== null && !ownWindows.includes(window)) scoped.push({ window, scope });
    }
  });
  const lengths = new Map<string, Set<string>>();
  for (const { window, scope } of scoped) {
    lengths.set(scope, (lengths.get(scope) ?? new Set()).add(window.kind));
  }
  // A scope's windows together, in the order the scopes first come.
  const order = [...lengths.keys()];
  scoped.sort((left, right) => order.indexOf(left.scope) - order.indexOf(right.scope));
  for (const { window, scope } of scoped) {
    rows.push({
      label: (lengths.get(scope)?.size ?? 0) > 1 ? `${scope} · ${KIND_LABEL[window.kind]}` : scope,
      reading: readWindow(window, checkedAt, now, scope),
    });
  }
  return rows;
}

/** The window the ring shows: of the plan's session and long window, the one that stops it first. */
export function bindingOf(plan: PlanReading): WindowReading | null {
  return tightest([plan.session, plan.long].filter((window) => window !== null));
}

/**
 * The ring's inner arc: of the models' own windows on the plan (Fable's week), the one that
 * stops its model first. Null on a plan with none, and where the ring's own window already is
 * that model's.
 */
export function modelBindingOf(plan: PlanReading): WindowReading | null {
  if (bindingOf(plan)?.scoped) return null;
  return tightest(plan.rows.map((row) => row.reading).filter((reading) => reading.scoped));
}

/**
 * The ring's figure: the percent of its binding window used, or once the plan is out, how long
 * until it frees ("45m", "3h", "2d").
 */
export function ringFigure(plan: PlanReading, now: number): string | null {
  const binding = bindingOf(plan);
  if (binding === null) return null;
  if (plan.tone === "out") {
    const until = freedAt(plan);
    if (until !== null) return shortWait(until - now);
  }
  return String(100 - binding.left);
}

/**
 * Where the ring's notch sits: the percent of its binding window an even pace would have used by
 * now. Short of the notch, the window lasts to its reset; past it, the pace runs it out. None
 * once out, or at either end.
 */
export function paceMark(plan: PlanReading): number | null {
  const binding = bindingOf(plan);
  if (plan.tone === "out" || binding === null || binding.evenLeft === null) return null;
  const even = 100 - binding.evenLeft;
  return even > 0 && even < 100 ? even : null;
}

/** Coordinate space and radii for the Swiss Precision Disc dial (32×32 box, centred at 16). */
export const DIAL_BOX = 32;
const DIAL_CENTER = DIAL_BOX / 2;
export const DIAL_BANDS = {
  solo: { outerIn: 8.5, outerOut: 14.4 },
  dual: { outerIn: 11.1, outerOut: 14.4, innerIn: 8.2, innerOut: 10.1 },
} as const;
/** Half-width (in percent) of the negative-space cut carved through the band at an even pace. */
const PACE_GAP_HALF = 1.1;

function dialPoint(radius: number, percent: number) {
  const angle = (percent / 100) * 2 * Math.PI - Math.PI / 2;
  return {
    x: Math.round((DIAL_CENTER + radius * Math.cos(angle)) * 100) / 100,
    y: Math.round((DIAL_CENTER + radius * Math.sin(angle)) * 100) / 100,
  };
}

/**
 * An annular sector centred in the 32-wide dial, sweeping clockwise from 12 o'clock between
 * `startPercent` and `endPercent`. Full circles wind outer CW and inner CCW so both nonzero and
 * evenodd fill rules keep the hub transparent over glass surfaces.
 */
export function ringSectorPath(
  rIn: number,
  rOut: number,
  startPercent: number,
  endPercent: number,
): string {
  const start = Math.max(0, Math.min(100, startPercent));
  const end = Math.max(0, Math.min(100, endPercent));
  if (end - start <= 0.05) return "";
  if (end - start >= 99.9) {
    return (
      `M ${DIAL_CENTER} ${DIAL_CENTER - rOut} ` +
      `A ${rOut} ${rOut} 0 1 1 ${DIAL_CENTER} ${DIAL_CENTER + rOut} ` +
      `A ${rOut} ${rOut} 0 1 1 ${DIAL_CENTER} ${DIAL_CENTER - rOut} Z ` +
      `M ${DIAL_CENTER} ${DIAL_CENTER - rIn} ` +
      `A ${rIn} ${rIn} 0 1 0 ${DIAL_CENTER} ${DIAL_CENTER + rIn} ` +
      `A ${rIn} ${rIn} 0 1 0 ${DIAL_CENTER} ${DIAL_CENTER - rIn} Z`
    );
  }
  const o1 = dialPoint(rOut, start);
  const o2 = dialPoint(rOut, end);
  const i1 = dialPoint(rIn, start);
  const i2 = dialPoint(rIn, end);
  const large = end - start > 50 ? 1 : 0;
  return (
    `M ${o1.x} ${o1.y} A ${rOut} ${rOut} 0 ${large} 1 ${o2.x} ${o2.y} ` +
    `L ${i2.x} ${i2.y} A ${rIn} ${rIn} 0 ${large} 0 ${i1.x} ${i1.y} Z`
  );
}

/** The notch at `percent` across the dial's outer band in a 32-wide box, from inside to out. */
export function notchAt(
  percent: number,
  hasModel = false,
): {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
} {
  const band = hasModel ? DIAL_BANDS.dual : DIAL_BANDS.solo;
  const inner = dialPoint(band.outerIn - 0.3, percent);
  const outer = dialPoint(band.outerOut + 0.3, percent);
  return { x1: inner.x, y1: inner.y, x2: outer.x, y2: outer.y };
}

interface DialSectors {
  readonly well: string;
  readonly base: string;
  readonly over: string;
  readonly crossed: boolean;
  readonly notch: ReturnType<typeof notchAt> | null;
}

/**
 * The Swiss Precision Disc's outer band paths for `used`% against an even-pace `mark`.
 * Short of `mark`, the well is unbroken and a quiet tick marks pace ahead; once `used` reaches
 * `mark`, a transparent negative-space cut slices the band cleanly at `mark` and `over` carries
 * the overspend wedge past it.
 */
export function dialSectors(used: number, mark: number | null, hasModel: boolean): DialSectors {
  const band = hasModel ? DIAL_BANDS.dual : DIAL_BANDS.solo;
  const clamped = Math.max(0, Math.min(100, used));
  const crossed = mark !== null && clamped >= mark;
  const notch = mark === null ? null : notchAt(mark, hasModel);
  if (!crossed || mark === null) {
    return {
      well: ringSectorPath(band.outerIn, band.outerOut, 0, 100),
      base: ringSectorPath(band.outerIn, band.outerOut, 0, clamped),
      over: "",
      crossed: false,
      notch,
    };
  }
  const beforeCut = Math.max(0, mark - PACE_GAP_HALF);
  const afterCut = Math.min(100, mark + PACE_GAP_HALF);
  const wellBefore = ringSectorPath(band.outerIn, band.outerOut, 0, beforeCut);
  const wellAfter = ringSectorPath(band.outerIn, band.outerOut, afterCut, 100);
  return {
    well: [wellBefore, wellAfter].filter((part) => part !== "").join(" "),
    base: ringSectorPath(band.outerIn, band.outerOut, 0, beforeCut),
    over: clamped > afterCut ? ringSectorPath(band.outerIn, band.outerOut, afterCut, clamped) : "",
    crossed: true,
    notch,
  };
}

/** When an out plan frees: the later reset of the windows that hold it. */
function freedAt(plan: PlanReading): number | null {
  const until = Math.max(
    ...[plan.session, plan.long].flatMap((window) =>
      window !== null && !window.scoped && window.tone === "out" && window.resetsAt !== null
        ? [window.resetsAt]
        : [],
    ),
  );
  return Number.isFinite(until) ? until : null;
}

/** A wait in its largest unit, rounded up: "45m", "3h", "2d". */
export function shortWait(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / MINUTE));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.ceil(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.ceil(hours / 24)}d`;
}

/**
 * The card's order: the ring's plan first, then where there is the most room, so the next plan
 * to hop to sits under the one you're on. Out plans go last.
 */
export function boardOrder(
  plans: ReadonlyArray<PlanReading>,
  ring: PlanReading | null,
): ReadonlyArray<PlanReading> {
  const room = (plan: PlanReading) => bindingOf(plan)?.left ?? -1;
  const rest = plans
    .filter((plan) => plan !== ring)
    .sort(
      (left, right) =>
        SEVERITY[left.tone] - SEVERITY[right.tone] ||
        room(right) - room(left) ||
        left.name.localeCompare(right.name),
    );
  return ring === null ? rest : [ring, ...rest];
}

function withNote(reading: WindowReading | null, note: string): WindowReading | null {
  return reading === null ? null : { ...reading, note: reading.note ?? note };
}

/** Every plan, the ones at work first, then the worse off, then by name. */
export function readPlans(
  accounts: ReadonlyArray<LimitAccount>,
  accountOf: (instance: InstanceKey) => LimitAccount | null,
  work: ChatWork,
  providerName: (driver: LimitAccount["driver"]) => string,
  now: number,
  /** Each account's next renewal by its key (`renewalsByAccount`). */
  renewals: ReadonlyMap<string, number> = new Map(),
): ReadonlyArray<PlanReading> {
  const working = new Map<string, number>();
  for (const [instance, count] of work.working) {
    const account = accountOf(instance);
    if (account) working.set(account.key, (working.get(account.key) ?? 0) + count);
  }
  return accounts
    .map((account) =>
      readPlan(
        account,
        working.get(account.key) ?? 0,
        providerName(account.driver),
        now,
        renewals.get(account.key) ?? null,
      ),
    )
    .sort(
      (left, right) =>
        Number(right.working > 0) - Number(left.working > 0) ||
        SEVERITY[right.tone] - SEVERITY[left.tone] ||
        left.name.localeCompare(right.name),
    );
}

/**
 * The plan the ring shows: the plan you're on. Of the plans with a chat at
 * work, the worst off; with none at work, the plan of the chat written to
 * last; else the first.
 */
export function ringPlan(
  plans: ReadonlyArray<PlanReading>,
  lastWritten: LimitAccount | null,
): PlanReading | null {
  const atWork = plans.filter((plan) => plan.working > 0);
  if (atWork.length > 0) {
    return atWork.reduce((best, plan) => (SEVERITY[plan.tone] > SEVERITY[best.tone] ? plan : best));
  }
  return plans.find((plan) => plan.account.key === lastWritten?.key) ?? plans[0] ?? null;
}

/**
 * Every active plan for the home header: plans with Cells working now or active usage in their
 * current window, falling back to the primary ring when all plans are fresh and idle. Capped to
 * `limit` by urgency (working first, then severity, then least room left), and ordered calmly by
 * severity and usage so rings stay put as turns finish.
 */
export function activePlans(
  plans: ReadonlyArray<PlanReading>,
  fallback: PlanReading | null,
  limit = Infinity,
): ReadonlyArray<PlanReading> {
  if (limit <= 0) return [];
  const leftOf = (plan: PlanReading) => bindingOf(plan)?.left ?? 100;
  const active = plans.filter((plan) => {
    const binding = bindingOf(plan);
    return binding !== null && (plan.working > 0 || binding.left < 100);
  });
  if (active.length === 0) {
    return fallback !== null && bindingOf(fallback) !== null ? [fallback] : [];
  }
  const chosen =
    active.length <= limit
      ? [...active]
      : [...active]
          .sort(
            (left, right) =>
              Number(right.working > 0) - Number(left.working > 0) ||
              SEVERITY[right.tone] - SEVERITY[left.tone] ||
              leftOf(left) - leftOf(right) ||
              left.name.localeCompare(right.name),
          )
          .slice(0, limit);
  return chosen.sort(
    (left, right) =>
      SEVERITY[right.tone] - SEVERITY[left.tone] ||
      leftOf(left) - leftOf(right) ||
      left.name.localeCompare(right.name),
  );
}

/**
 * Where the plan you're on stands: the line to read, and under it only what the rows don't say,
 * how long a run out leaves it waiting.
 */
export interface Standing {
  readonly tone: PlanTone;
  readonly lead: string;
  readonly detail: string | null;
}

const DAY = 24 * 60 * MINUTE;

/** When `at` comes: "in 2h 10m" under a day, else its clock ("Tue 20.00"). */
function whenAt(
  at: number,
  now: number,
  clock: (at: number) => string,
  duration: (ms: number) => string,
): string {
  return at - now < DAY ? `in ${duration(at - now)}` : clock(at);
}

/**
 * The ring's plan, said at the card's top: limited until when; else when the pace runs it out
 * and how long before its reset; else, low on room, what is left; else whether its pace lasts
 * the long window (the week), once that can be judged; else when it resets. Its rows say each
 * window's reset.
 */
export function standingOf(
  plan: PlanReading,
  now: number,
  clock: (at: number) => string,
  duration: (ms: number) => string,
): Standing | null {
  const until = freedAt(plan);
  if (until !== null) {
    return { tone: "out", lead: `Limited until ${clock(until)}`, detail: null };
  }
  // A model's own window stops that model only, never the plan.
  const next = [plan.session, plan.long]
    .flatMap((window) =>
      window !== null && !window.scoped && window.runsOutAt !== null && window.resetsAt !== null
        ? [{ at: window.runsOutAt, resetsAt: window.resetsAt }]
        : [],
    )
    .sort((left, right) => left.at - right.at)[0];
  if (next !== undefined) {
    return {
      tone: "short",
      lead: `Runs out ${clock(next.at)}`,
      detail: `${duration(next.resetsAt - next.at)} before it resets ${clock(next.resetsAt)}`,
    };
  }
  const binding = bindingOf(plan);
  if (binding === null || binding.resetsAt === null) return null;
  // Short only for a model's own window, the plan itself has room: its row says so.
  if (binding.left <= 10) return { tone: "short", lead: `${binding.left}% left`, detail: null };
  const judged = [plan.long, plan.session].find(
    (window) => window !== null && !window.scoped && window.pace !== null,
  );
  if (judged?.resetsAt == null) {
    return {
      tone: "fine",
      lead: `Resets ${whenAt(binding.resetsAt, now, clock, duration)}`,
      detail: null,
    };
  }
  return {
    tone: "fine",
    lead: judged.pace === "on" ? "On pace" : "Lasts at this pace",
    detail: null,
  };
}

/**
 * A row's when: when the pace runs the window out, if it does before the reset; else when it
 * resets. Its bar's tick says the pace. `both` says the reset after a run out too, where there
 * is room.
 */
export function windowWhen(
  window: WindowReading,
  now: number,
  clock: (at: number) => string,
  duration: (ms: number) => string,
  both = false,
): string {
  if (window.resetsAt === null) return "";
  const resets = whenAt(window.resetsAt, now, clock, duration);
  if (window.runsOutAt === null) return `Resets ${resets}`;
  const out = `Runs out ${clock(window.runsOutAt)}`;
  return both ? `${out} · resets ${resets}` : out;
}
