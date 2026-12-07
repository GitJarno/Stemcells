import { describe, expect, it } from "vite-plus/test";

import type { LimitAccount, LimitWindow } from "../upstream/limitAccounts";
import {
  activePlans,
  boardOrder,
  DIAL_BANDS,
  dialSectors,
  maskedEmail,
  modelBindingOf,
  notchAt,
  paceMark,
  readPlan,
  readPlans,
  readWindow,
  ringFigure,
  ringPlan,
  ringSectorPath,
  shortWait,
  standingOf,
  windowWhen,
} from "./plans";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const NOW = Date.parse("2026-10-24T12:00:00Z");

/** A window of `hours` that opened `elapsedHours` ago with `used` percent spent. */
const window = (
  id: string,
  kind: LimitWindow["kind"],
  label: string,
  used: number,
  hours: number,
  elapsedHours: number,
): LimitWindow => ({
  id,
  kind,
  label,
  usedPercent: used,
  windowDurationMins: hours * 60,
  resetsAt: new Date(NOW + (hours - elapsedHours) * HOUR).toISOString(),
});

const account = (
  key: string,
  windows: ReadonlyArray<LimitWindow>,
  extra: Partial<LimitAccount> = {},
): LimitAccount =>
  ({
    key,
    driver: "claudeAgent",
    displayName: null,
    email: undefined,
    plan: undefined,
    accentColor: undefined,
    environments: [],
    sourceLabel: null,
    redeem: null,
    limits: { checkedAt: new Date(NOW).toISOString(), windows },
    ...extra,
  }) as LimitAccount;

const clock = (at: number) => new Date(at).toISOString().slice(11, 16);
const duration = (ms: number) => `${Math.round(ms / MINUTE)}m`;

describe("a window's reading", () => {
  it("runs out before its reset when the pace so far empties it first", () => {
    // 60% spent in 2 of 5 hours: the last 40% lasts 1h20m, the reset is 3h off.
    const reading = readWindow(window("s", "session", "Session", 60, 5, 2), NOW, NOW);
    expect(reading.left).toBe(40);
    expect(reading.runsOutAt).toBe(NOW + 80 * MINUTE);
    expect(reading.evenLeft).toBe(60);
    expect(reading.tone).toBe("short");
  });

  it("holds out when the pace lasts to the reset", () => {
    const reading = readWindow(window("w", "weekly", "Weekly", 30, 168, 84), NOW, NOW);
    expect(reading.runsOutAt).toBeNull();
    expect(reading.tone).toBe("fine");
  });

  it("judges no pace before a tenth of the window, and a little spent lasts", () => {
    expect(readWindow(window("s", "session", "Session", 40, 5, 0.25), NOW, NOW)).toMatchObject({
      runsOutAt: null,
      pace: null,
    });
    expect(readWindow(window("w", "weekly", "Weekly", 2, 168, 20), NOW, NOW)).toMatchObject({
      runsOutAt: null,
      pace: "under",
    });
  });

  it("reads its pace in upstream's band, and runs out only once ahead of it", () => {
    const at = (used: number) =>
      readWindow(window("w", "weekly", "Weekly", used, 168, 84), NOW, NOW);
    expect(at(30)).toMatchObject({ pace: "under", runsOutAt: null, tone: "fine" });
    // 4 points over an even pace: on pace, no alarm, though the strict average ends just early.
    expect(at(54)).toMatchObject({ pace: "on", runsOutAt: null, tone: "fine" });
    expect(at(70).pace).toBe("ahead");
    expect(at(70).runsOutAt).toBe(NOW + 36 * HOUR);
    expect(at(70).tone).toBe("short");
  });

  it("is short at a tenth left, out at nothing, and full again past its reset", () => {
    expect(readWindow(window("w", "weekly", "Weekly", 90, 168, 160), NOW, NOW).tone).toBe("short");
    expect(readWindow(window("w", "weekly", "Weekly", 100, 168, 100), NOW, NOW).tone).toBe("out");
    const refilled = readWindow(window("s", "session", "Session", 100, 5, 6), NOW, NOW);
    expect(refilled).toMatchObject({ left: 100, tone: "fine", resetsAt: null });
  });
});

describe("a plan's windows", () => {
  it("read the plan's own week; a model's week running short only marks it, named", () => {
    const general = window("seven_day", "weekly", "Weekly", 18, 168, 84);
    const roomy = window("seven_day_fable", "weekly", "Weekly · Fable", 40, 168, 84);
    expect(readPlan(account("a", [general, roomy]), 0, "Claude", NOW).long).toMatchObject({
      left: 82,
      tone: "fine",
      note: null,
    });
    const short = window("seven_day_opus", "weekly", "Weekly · Opus", 95, 168, 84);
    expect(readPlan(account("a", [general, short]), 0, "Claude", NOW).long).toMatchObject({
      left: 82,
      tone: "short",
      note: "Opus 5%",
    });
  });

  it("never call a plan out, or say until when it is limited, for one model's spent week", () => {
    const plan = readPlan(
      account("a", [
        window("seven_day", "weekly", "Weekly", 30, 168, 84),
        window("seven_day_fable", "weekly", "Weekly · Fable", 100, 168, 84),
      ]),
      1,
      "Claude",
      NOW,
    );
    expect(plan.tone).toBe("short");
    expect(standingOf(plan, NOW, clock, duration)).toMatchObject({
      tone: "fine",
      lead: "Lasts at this pace",
    });
    // With only families' weeks, the tightest stands in, short at worst.
    const families = readPlan(
      account("b", [
        window("gemini", "weekly", "Gemini · Weekly", 100, 168, 84),
        window("claude", "weekly", "Claude · Weekly", 20, 168, 84),
      ]),
      0,
      "Antigravity",
      NOW,
    );
    expect(families.long).toMatchObject({ left: 0, tone: "short", note: "Gemini", scoped: true });
  });

  it("block the session while the plan's week is spent, until the week resets", () => {
    const plan = readPlan(
      account("a", [
        window("five_hour", "session", "Session", 20, 5, 1),
        window("seven_day", "weekly", "Weekly", 100, 168, 160),
      ]),
      0,
      "Claude",
      NOW,
    );
    expect(plan.session).toMatchObject({ left: 0, tone: "out", resetsAt: plan.long?.resetsAt });
  });

  it("take the month only when the plan has no week, and say so", () => {
    const month = window("m", "monthly", "Monthly", 40, 720, 360);
    expect(readPlan(account("a", [month]), 0, "Cursor", NOW).long?.note).toBe("month");
    const week = window("w", "weekly", "Weekly", 10, 168, 84);
    expect(readPlan(account("a", [week, month]), 0, "Codex", NOW).long?.left).toBe(90);
  });

  it("go by the person's name, else a masked email, never the whole address", () => {
    expect(readPlan(account("a", [], { displayName: "Work" }), 0, "Claude", NOW)).toMatchObject({
      name: "Work",
      named: true,
    });
    // An instance's default name says the provider, not which account.
    expect(
      readPlan(
        account("a", [], { displayName: "Claude", email: "someone@example.com" }),
        0,
        "Claude Code",
        NOW,
      ),
    ).toMatchObject({ name: "so…@example.com", named: false });
    expect(
      readPlan(account("a", [], { email: "someone@example.com" }), 0, "Claude", NOW).name,
    ).toBe("so…@example.com");
    expect(maskedEmail("j@example.com")).toBe("j…@example.com");
  });
});

describe("the ring's plan", () => {
  const fine = account("fine", [window("s", "session", "Session", 10, 5, 2)]);
  const short = account("short", [window("s", "session", "Session", 60, 5, 2)]);
  const idle = account("idle", [window("s", "session", "Session", 0, 5, 1)]);
  const plansWith = (working: Record<string, number>) =>
    readPlans(
      [fine, short, idle],
      (instance) => [fine, short, idle].find((candidate) => candidate.key === instance) ?? null,
      { working: new Map(Object.entries(working)), lastWritten: null },
      () => "Claude",
      NOW,
    );

  it("is the worst off of the plans at work, never one nobody is using", () => {
    expect(ringPlan(plansWith({ fine: 2, short: 1 }), null)?.account.key).toBe("short");
    expect(ringPlan(plansWith({ fine: 1 }), null)?.account.key).toBe("fine");
  });

  it("is the plan written to last while none works", () => {
    expect(ringPlan(plansWith({}), idle)?.account.key).toBe("idle");
  });

  it("lists the plans at work first, then the worse off", () => {
    expect(plansWith({ fine: 1 }).map((plan) => plan.account.key)).toEqual([
      "fine",
      "short",
      "idle",
    ]);
  });

  it("shows every active plan (working or in use), drops untouched 0% plans, and falls back when all are idle", () => {
    const busy = plansWith({ fine: 1, short: 1 });
    // Both working plans show, ordered by severity then usage; untouched 0% idle stays out.
    expect(activePlans(busy, ringPlan(busy, null), 3).map((plan) => plan.account.key)).toEqual([
      "short",
      "fine",
    ]);
    // Order stays calm when a turn finishes so rings do not swap places.
    const calmed = plansWith({ fine: 1 });
    expect(activePlans(calmed, ringPlan(calmed, null), 3).map((plan) => plan.account.key)).toEqual([
      "short",
      "fine",
    ]);
    // Capping prioritizes working plans when more than `limit` are active.
    expect(activePlans(calmed, ringPlan(calmed, null), 1).map((plan) => plan.account.key)).toEqual([
      "fine",
    ]);
    // When every plan is fresh at 0% and idle, falls back to the primary ring.
    const fresh = readPlans(
      [idle],
      () => idle,
      { working: new Map(), lastWritten: null },
      () => "Claude",
      NOW,
    );
    expect(activePlans(fresh, ringPlan(fresh, null), 3).map((plan) => plan.account.key)).toEqual([
      "idle",
    ]);
  });
});

describe("where the plan you're on stands", () => {
  it("says when the pace runs it out and how long before its reset", () => {
    const plan = readPlan(
      account("a", [window("s", "session", "Session", 60, 5, 2)]),
      1,
      "Claude",
      NOW,
    );
    expect(standingOf(plan, NOW, clock, duration)).toEqual({
      tone: "short",
      lead: "Runs out 13:20",
      detail: "100m before it resets 15:00",
    });
  });

  it("says until when a plan that has run out is limited: its later reset", () => {
    const plan = readPlan(
      account("a", [
        window("s", "session", "Session", 100, 5, 4),
        window("w", "weekly", "Weekly", 100, 168, 166),
      ]),
      0,
      "Claude",
      NOW,
    );
    expect(standingOf(plan, NOW, clock, duration)).toEqual({
      tone: "out",
      lead: "Limited until 14:00",
      detail: null,
    });
  });

  it("says whether the pace lasts the week, else when it resets, and what is left once low, nothing its rows say", () => {
    const standing = (windows: ReadonlyArray<LimitWindow>) =>
      standingOf(readPlan(account("a", windows), 1, "Claude", NOW), NOW, clock, duration);
    expect(standing([window("w", "weekly", "Weekly", 30, 168, 84)])).toEqual({
      tone: "fine",
      lead: "Lasts at this pace",
      detail: null,
    });
    expect(
      standing([
        window("s", "session", "Session", 10, 5, 2),
        window("w", "weekly", "Weekly", 52, 168, 84),
      ]),
    ).toEqual({ tone: "fine", lead: "On pace", detail: null });
    // Too early in the week to judge: when it resets.
    expect(standing([window("w", "weekly", "Weekly", 4, 168, 6)])).toEqual({
      tone: "fine",
      lead: `Resets ${clock(NOW + 162 * HOUR)}`,
      detail: null,
    });
    // Too early in the window to judge a pace, but low all the same.
    const low = readPlan(
      account("a", [window("s", "session", "Session", 95, 5, 0.25)]),
      1,
      "Claude",
      NOW,
    );
    expect(standingOf(low, NOW, clock, duration)).toEqual({
      tone: "short",
      lead: "5% left",
      detail: null,
    });
  });
});

describe("a row's when", () => {
  it("says the reset, or the run out first, and on the page both; never the pace its tick shows", () => {
    const pacing = readWindow(window("s", "session", "Session", 60, 5, 2), NOW, NOW);
    expect(windowWhen(pacing, NOW, clock, duration)).toBe("Runs out 13:20");
    expect(windowWhen(pacing, NOW, clock, duration, true)).toBe("Runs out 13:20 · resets in 180m");
    const resets = clock(NOW + 84 * HOUR);
    const week = (used: number) =>
      readWindow(window("w", "weekly", "Weekly", used, 168, 84), NOW, NOW);
    expect(windowWhen(week(30), NOW, clock, duration)).toBe(`Resets ${resets}`);
    expect(windowWhen(week(52), NOW, clock, duration)).toBe(`Resets ${resets}`);
    const early = readWindow(window("w", "weekly", "Weekly", 4, 168, 6), NOW, NOW);
    expect(windowWhen(early, NOW, clock, duration)).toBe(`Resets ${clock(NOW + 162 * HOUR)}`);
  });
});

describe("the Swiss precision disc geometry", () => {
  it("places the pace notch on the outer band and splits into base + overspend once crossed", () => {
    const plan = (windows: ReadonlyArray<LimitWindow>) =>
      readPlan(account("a", windows), 0, "Claude", NOW);
    expect(paceMark(plan([window("w", "weekly", "Weekly", 30, 168, 84)]))).toBe(50);
    expect(paceMark(plan([window("w", "weekly", "Weekly", 100, 168, 84)]))).toBeNull();
    // A quarter round is three o'clock (y = 16 in the 32×32 box), crossing the outer band.
    expect(notchAt(25)).toEqual({ x1: 24.2, y1: 16, x2: 30.7, y2: 16 });
    expect(notchAt(25, true)).toEqual({ x1: 26.8, y1: 16, x2: 30.7, y2: 16 });

    const under = dialSectors(30, 50, false);
    expect(under.crossed).toBe(false);
    expect(under.base).not.toBe("");
    expect(under.over).toBe("");
    expect(under.notch).not.toBeNull();

    const ahead = dialSectors(75, 60, true);
    expect(ahead.crossed).toBe(true);
    expect(ahead.base).not.toBe("");
    expect(ahead.over).not.toBe("");

    expect(ringSectorPath(DIAL_BANDS.dual.innerIn, DIAL_BANDS.dual.innerOut, 0, 0)).toBe("");
    expect(ringSectorPath(DIAL_BANDS.dual.innerIn, DIAL_BANDS.dual.innerOut, 0, 100)).toContain(
      "Z M",
    );
  });
});

describe("a plan's card rows", () => {
  const rowsOf = (windows: ReadonlyArray<LimitWindow>) =>
    readPlan(account("a", windows), 0, "Claude", NOW).rows.map((row) => ({
      label: row.label,
      used: 100 - row.reading.left,
      tone: row.reading.tone,
    }));

  it("list the session, the week, then each model's own week, without the month beside it", () => {
    expect(
      rowsOf([
        window("s", "session", "Session", 34, 5, 2),
        window("w", "weekly", "Weekly", 30, 168, 84),
        window("f", "weekly", "Weekly · Fable", 95, 168, 84),
        window("m", "monthly", "Monthly spend", 50, 720, 300),
      ]),
    ).toEqual([
      { label: "Session", used: 34, tone: "fine" },
      // The plan's own week stays fine; the model running short has its own row.
      { label: "Week", used: 30, tone: "fine" },
      { label: "Fable", used: 95, tone: "short" },
    ]);
  });

  it("name a scope's windows by their length when it has several, and never list one twice", () => {
    expect(
      rowsOf([
        window("ps", "session", "Pro · Session", 10, 5, 2),
        window("fs", "session", "Flash · Session", 10, 5, 2),
        window("pw", "weekly", "Pro · Weekly", 20, 168, 84),
        window("fw", "weekly", "Flash · Weekly", 20, 168, 84),
      ]).map((row) => row.label),
    ).toEqual(["Pro · Session", "Pro · Week", "Flash · Session", "Flash · Week"]);
    // A lone window of each length is the plan's own, whatever its label.
    expect(
      rowsOf([
        window("s", "session", "Go · Session", 10, 5, 2),
        window("w", "weekly", "Go · Weekly", 20, 168, 84),
      ]).map((row) => row.label),
    ).toEqual(["Session", "Week"]);
    expect(
      rowsOf([
        window("s", "session", "Session", 10, 5, 2),
        window("f", "weekly", "Weekly · Fable", 20, 168, 84),
      ]).map((row) => row.label),
    ).toEqual(["Session", "Week"]);
  });
});

describe("the ring", () => {
  it("shows what the window that stops the plan first has used", () => {
    const plan = readPlan(
      account("a", [
        window("s", "session", "Session", 34, 5, 2),
        window("w", "weekly", "Weekly", 66, 168, 120),
      ]),
      0,
      "Claude",
      NOW,
    );
    expect(ringFigure(plan, NOW)).toBe("66");
  });

  it("shows how long until an out plan frees", () => {
    const plan = readPlan(
      account("a", [window("s", "session", "Session", 100, 5, 4.25)]),
      0,
      "Claude",
      NOW,
    );
    expect(ringFigure(plan, NOW)).toBe("45m");
    expect(shortWait(3 * HOUR - MINUTE)).toBe("3h");
    expect(shortWait(30 * HOUR)).toBe("2d");
  });

  it("lists its plan first, then the most room, the out plans last", () => {
    const plan = (key: string, used: number) =>
      readPlan(account(key, [window("w", "weekly", "Weekly", used, 168, 100)]), 0, key, NOW);
    const on = plan("on", 50);
    const roomy = plan("roomy", 10);
    const tight = plan("tight", 40);
    const out = plan("out", 100);
    expect(boardOrder([out, tight, on, roomy], on).map((p) => p.account.key)).toEqual([
      "on",
      "roomy",
      "tight",
      "out",
    ]);
  });
});

describe("the ring's inner arc", () => {
  const own = [
    window("s", "session", "Session", 30, 5, 2),
    window("w", "weekly", "Weekly", 40, 168, 84),
  ];

  it("is the model's own window that stops its model first", () => {
    const plan = readPlan(
      account("a", [
        ...own,
        window("f", "weekly", "Weekly · Fable", 70, 168, 84),
        window("o", "weekly", "Weekly · Opus", 20, 168, 84),
      ]),
      0,
      "Claude",
      NOW,
    );
    expect(modelBindingOf(plan)).toMatchObject({ left: 30, scoped: true });
  });

  it("is absent on a plan whose models share its windows", () => {
    expect(modelBindingOf(readPlan(account("a", own), 0, "Claude", NOW))).toBeNull();
  });
});
