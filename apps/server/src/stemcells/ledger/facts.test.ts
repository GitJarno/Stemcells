import * as DateTime from "effect/DateTime";
import { describe, expect, it } from "vite-plus/test";

import type { LedgerRequest, LedgerRun, LedgerThread } from "../upstream/ledger.ts";
import { landingOf } from "../needs/verdict.ts";
import { factsOf, judgementOf, landedOf } from "./facts.ts";

const MINUTE = 60_000;
const at = (minutes: number) =>
  DateTime.formatIso(DateTime.makeUnsafe(Date.UTC(2026, 9, 23, 9, minutes)));

const cell = (overrides: Partial<LedgerThread> = {}): LedgerThread => ({
  threadId: "thread-pip",
  projectId: "project-harbor",
  ran: true,
  driver: "claudeAgent",
  createdAt: at(0),
  settledAt: null,
  merged: [],
  ...overrides,
});

const run = (overrides: Partial<LedgerRun> = {}): LedgerRun => ({
  threadId: "thread-pip",
  runId: "run-1",
  ordinal: 1,
  status: "completed",
  startedAt: at(0),
  completedAt: at(30),
  reply: "Shipped.\n\n**Done:** the header is fixed",
  requests: [],
  ...overrides,
});

const asked = (from: number, to: number | null): LedgerRequest => ({
  createdAt: at(from),
  resolvedAt: to === null ? null : at(to),
});

describe("the facts true of a chat", () => {
  it("a chat is born with its name, its driver and its project, and nothing of its words", () => {
    expect(factsOf(cell())).toEqual([
      {
        key: "born:thread-pip",
        kind: "born",
        threadId: "thread-pip",
        at: at(0),
        data: {
          name: expect.stringMatching(/^\p{Lu}/u),
          driver: "claudeAgent",
          projectId: "project-harbor",
        },
      },
    ]);
    // Born of its first run: until it has one, there is no provider to say it ran on.
    expect(factsOf(cell({ ran: false }))).toEqual([]);
  });

  it.each([
    ["interrupted", at(0), at(30)],
    ["failed", at(0), at(30)],
    ["cancelled", at(0), at(30)],
    ["rolled_back", at(0), at(30)],
    ["running", at(0), null],
    // Never started: it was queued, then completed without a start to count from.
    ["completed", null, at(30)],
  ])("a %s run from %s to %s didn't land", (status, startedAt, completedAt) => {
    expect(landedOf(run({ status, startedAt, completedAt }))).toEqual([]);
  });

  it("a completed run landed, once, at its landing", () => {
    expect(landedOf(run())).toEqual([
      {
        key: "landed:run-1",
        kind: "landed",
        threadId: "thread-pip",
        at: at(30),
        data: { runId: "run-1", ms: 30 * MINUTE, aloneMs: 30 * MINUTE, asks: 0, closeOut: "done" },
      },
    ]);
  });

  it("time alone is the run less the waits that held it, and its asks are those waits", () => {
    const [fact] = landedOf(
      run({
        requests: [
          // Held it for 5 minutes.
          asked(5, 10),
          // Overlaps the first: counted once, 2 more minutes.
          asked(8, 12),
          // Never answered: it waited until the landing, 3 minutes.
          asked(27, null),
        ],
      }),
    );
    expect(fact?.data).toMatchObject({ ms: 30 * MINUTE, aloneMs: 20 * MINUTE, asks: 3 });
  });

  it.each([
    ["Shipped.\n\n**Done:** the header is fixed", "done"],
    ["Two ways to go.\n\n**Left:** you — pick one", "left"],
    ["All set, I think.", null],
    [null, null],
  ] as const)("a reply ending %j closes out %s", (reply, closeOut) => {
    expect(landedOf(run({ reply }))[0]?.data).toMatchObject({ closeOut });
  });

  it("each settle is its own fact", () => {
    const first = factsOf(cell({ settledAt: at(40) })).find((fact) => fact.kind === "settled");
    const second = factsOf(cell({ settledAt: at(90) })).find((fact) => fact.kind === "settled");
    expect(first).toEqual({
      key: `settled:thread-pip:${at(40)}`,
      kind: "settled",
      threadId: "thread-pip",
      at: at(40),
      data: {},
    });
    expect(second?.key).not.toBe(first?.key);
  });

  it("a merged pull request is a fact at its forge's merge time, and none until it has one", () => {
    const merged = factsOf(
      cell({
        merged: [
          { id: "example.com/team/website#7", number: 7, mergedAt: "2026-10-23T09:45:00Z" },
          // No time of ours stands in: the first write is kept for good.
          { id: "example.com/team/website#8", number: 8, mergedAt: null },
        ],
      }),
    ).filter((fact) => fact.kind === "merged");
    expect(merged).toEqual([
      {
        key: "merged:thread-pip:example.com/team/website#7",
        kind: "merged",
        threadId: "thread-pip",
        at: at(45),
        data: { number: 7 },
      },
    ]);
  });
});

describe("a landing judged", () => {
  const judged = (
    landing: ReturnType<typeof landingOf>,
    acted: "answered" | "worked" | "handed" = "handed",
    pending = false,
  ) =>
    judgementOf({
      threadId: "thread-pip",
      runId: "run-1",
      landedAt: at(30),
      landing,
      acted,
      pending,
    });
  const checks = (ok: boolean) => ({
    goal: null,
    changed: null,
    checks: [{ kind: "test" as const, ok }],
  });
  const pullRequest = (
    state: "open" | "merged",
    checks: "passing" | "failing" | "pending" | null,
  ) => ({
    goal: null,
    changed: null,
    checks: [],
    pullRequest: {
      number: 7,
      url: "https://example.com/team/website/pull/7",
      state,
      draft: false,
      checks,
      conflicts: false,
    },
  });

  it("is a fact at the landing's own time, naming what showed it and nothing of its words", () => {
    expect(judged(landingOf("completed", { ...checks(true), pullRequest: null }))).toEqual([
      {
        key: "proven:run-1",
        kind: "proven",
        threadId: "thread-pip",
        at: at(30),
        data: { runId: "run-1", by: "checks-clean" },
      },
    ]);
    expect(judged(landingOf("completed", pullRequest("merged", null)))).toMatchObject([
      { data: { by: "pr-merged" } },
    ]);
    expect(judged(landingOf("completed", pullRequest("open", "passing")))).toMatchObject([
      { data: { by: "pr-checks-passing" } },
    ]);
  });

  it("shows no run by a pull request it didn't work on, though its own checks still do", () => {
    // Edits made after the Cell's pull request merged, never pushed, aren't in it.
    expect(judged(landingOf("completed", pullRequest("merged", null)), "worked")).toEqual([]);
    expect(judged(landingOf("completed", pullRequest("open", "passing")), "worked")).toEqual([]);
    // A question answered after the Cell's pull request merged changed nothing and pushed nothing.
    expect(judged(landingOf("completed", pullRequest("merged", null)), "answered")).toEqual([]);
    expect(judged(landingOf("completed", pullRequest("open", "passing")), "answered")).toEqual([]);
    expect(
      judged(landingOf("completed", { ...checks(true), pullRequest: null }), "answered"),
    ).toEqual([
      {
        key: "proven:run-1",
        kind: "proven",
        threadId: "thread-pip",
        at: at(30),
        data: { runId: "run-1", by: "checks-clean" },
      },
    ]);
  });

  it("keeps a run that worked and wasn't shown, with its verdict", () => {
    expect(judged(landingOf("completed", null))).toEqual([
      {
        key: "unproven:run-1",
        kind: "unproven",
        threadId: "thread-pip",
        at: at(30),
        data: { runId: "run-1", verdict: "claimed" },
      },
    ]);
    expect(judged(landingOf("completed", { ...checks(false), pullRequest: null }))).toMatchObject([
      { kind: "unproven", data: { verdict: "short" } },
    ]);
    expect(judged(landingOf("completed", pullRequest("open", "failing")))).toMatchObject([
      { kind: "unproven", data: { verdict: "short" } },
    ]);
    expect(judged(landingOf("completed", null), "worked")).toMatchObject([
      { kind: "unproven", data: { verdict: "claimed" } },
    ]);
    expect(
      judged(landingOf("completed", { ...checks(true), pullRequest: null }, true)),
    ).toMatchObject([{ kind: "unproven", data: { verdict: "short" } }]);
  });

  it("keeps nothing of a run that only answered, or whose pull request's checks still run", () => {
    expect(judged(landingOf("completed", null), "answered")).toEqual([]);
    expect(
      judged(landingOf("completed", { ...checks(false), pullRequest: null }), "answered"),
    ).toEqual([]);
    expect(judged(landingOf("completed", pullRequest("open", "failing")), "answered")).toEqual([]);
    expect(judged(landingOf("completed", pullRequest("open", "pending")), "handed", true)).toEqual(
      [],
    );
  });
});
