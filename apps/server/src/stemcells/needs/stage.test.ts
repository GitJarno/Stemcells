import * as DateTime from "effect/DateTime";
import { describe, expect, it } from "vite-plus/test";

import {
  HOUR,
  MINUTE,
  NOW,
  at,
  instanceId,
  pendingRequest,
  runId,
  shellFixture,
  threadId,
} from "../upstream/needs.fixture.ts";
import type { Stop } from "../../../../../stemcells/closeOut/closeOut.ts";
import { ASKI_INSTANCE_ID } from "../aski/instanceId.ts";
import { needOf, signalOf } from "./derive.ts";
import { conditionsOf, holdsOf } from "./conditions.ts";
import { standingsOf } from "./stage.ts";

const done: Stop = { ask: null, waits: false, line: "the header fix, merged as #12" };

/** The cards the list would hold for these shells. */
function cardsOf(...shells: ReadonlyArray<ReturnType<typeof shellFixture>>) {
  return shells.flatMap((shell) => {
    const signal = signalOf(shell, NOW);
    return signal === null || signal.kind === "prose" ? [] : [needOf(signal, {}, 1)];
  });
}

const stageOf = (
  shell: ReturnType<typeof shellFixture>,
  stop: Stop | null = done,
  cards = cardsOf(shell),
) =>
  standingsOf([shell], cards, stop === null ? new Map() : new Map([[shell.id, stop]]), NOW)[0]
    ?.stage ?? null;

describe("a Cell's stage", () => {
  it("says since when: its run's end once done, its run's start while it works", () => {
    const landed = shellFixture({ id: "landed", latestRunCompletedAt: at(-10 * MINUTE) });
    const flying = shellFixture({
      id: "flying",
      status: "running",
      activeRunId: runId("run-2"),
      latestRunStartedAt: at(-40 * MINUTE),
    });
    const cells = standingsOf([landed, flying], [], new Map(), NOW);
    expect(Object.fromEntries(cells.map((cell) => [cell.threadId, cell.since]))).toEqual({
      landed: DateTime.formatIso(at(-10 * MINUTE)),
      flying: DateTime.formatIso(at(-40 * MINUTE)),
    });
  });

  it("advances a working Cell's since when the person sends a message into an open run", () => {
    const steered = shellFixture({
      id: "steered",
      status: "running",
      activeRunId: runId("run-2"),
      activityRunStartedAt: at(-18 * HOUR),
      latestRunStartedAt: at(-18 * HOUR),
      latestUserAuthoredMessageAt: at(-30 * MINUTE),
    });
    const wake = shellFixture({
      id: "wake",
      status: "running",
      activeRunId: runId("run-3"),
      activityRunStartedAt: at(-5 * MINUTE),
      latestRunStartedAt: at(-5 * MINUTE),
      latestUserAuthoredMessageAt: at(-2 * HOUR),
    });
    const cells = standingsOf([steered, wake], [], new Map(), NOW);
    expect(Object.fromEntries(cells.map((cell) => [cell.threadId, cell.since]))).toEqual({
      steered: DateTime.formatIso(at(-30 * MINUTE)),
      wake: DateTime.formatIso(at(-5 * MINUTE)),
    });
  });

  it("is needs-you whenever it has a card, even with a run under way", () => {
    const asking = shellFixture({
      status: "waiting",
      activeRunId: runId("run-2"),
      pendingRuntimeRequest: pendingRequest("user_input"),
    });
    expect(stageOf(asking)).toBe("needs-you");
  });

  it("is needs-you on the parent when its subagent asks", () => {
    const parent = shellFixture({ status: "running", activeRunId: runId("run-2") });
    const child = shellFixture({
      id: "thread-reviewer",
      lineage: {
        rootThreadId: parent.id,
        parentThreadId: parent.id,
        relationshipToParent: "subagent",
      },
      pendingRuntimeRequest: pendingRequest("command"),
    });
    const cells = standingsOf([parent, child], cardsOf(child), new Map(), NOW);
    expect(cells.map((cell) => [cell.threadId, cell.stage])).toEqual([
      ["thread-floof", "needs-you"],
    ]);
  });

  it("is working while a run is under way, or while its turn waits on work it awaits", () => {
    expect(stageOf(shellFixture({ status: "running", activeRunId: runId("run-2") }), null)).toBe(
      "working",
    );
    expect(stageOf(shellFixture({ status: "queued" }), null)).toBe("working");
    expect(stageOf(shellFixture({ blockedOnThreadWait: true }))).toBe("working");
    const awaited = { taskId: "task-1", kind: "command", awaited: true } as const;
    expect(stageOf(shellFixture({ pendingBackgroundTasks: [awaited] }))).toBe("working");
  });

  it("has landed once its turn ended, though a dev server it started still runs", () => {
    const server = {
      taskId: "task-1",
      kind: "command",
      description: "Start the dev server",
    } as const;
    expect(stageOf(shellFixture({ pendingBackgroundTasks: [server] }))).toBe("done");
  });

  it("has landed short when its turn ended on what's left, with the line saying who it waits on", () => {
    const waiting: Stop = { ask: null, waits: true, line: "waiting: the review on #40" };
    const [cell] = standingsOf(
      [shellFixture()],
      [],
      new Map([[threadId("thread-floof"), waiting]]),
      NOW,
    );
    expect(cell).toMatchObject({
      stage: "done",
      line: "waiting: the review on #40",
      landing: { verdict: "short", proof: "left" },
    });
  });

  it("holds a Cell a usage limit stopped, armed or not: working on the wire, and neither asking nor done", () => {
    const stopped = shellFixture({
      status: "failed",
      lastErrorClass: "usage_limit",
      usageLimitResetAt: null,
      latestRunCompletedAt: at(-MINUTE),
    });
    const held = holdsOf(conditionsOf([stopped], NOW, false));
    const [cell] = standingsOf([stopped], cardsOf(stopped), new Map(), NOW, new Map(), held);
    expect(cell).toMatchObject({
      stage: "working",
      holds: "limit:codex:unknown",
      since: DateTime.formatIso(at(-MINUTE)),
    });
    const flying = shellFixture({ status: "running", activeRunId: runId("run-2") });
    expect(standingsOf([flying], [], new Map(), NOW)[0]?.holds).toBeNull();
  });

  it("is done when its turn ended and nothing holds it, with its own line", () => {
    const [cell] = standingsOf(
      [shellFixture()],
      [],
      new Map([[threadId("thread-floof"), done]]),
      NOW,
    );
    expect(cell).toMatchObject({ stage: "done", line: "the header fix, merged as #12" });
    const seenFailure = shellFixture({ status: "failed", lastVisitedAt: at(0) });
    expect(stageOf(seenFailure, null)).toBe("done");
  });

  it("has none when settled, snoozed, archived, never run, or Aski's own", () => {
    expect(stageOf(shellFixture({ settledAt: at(-MINUTE) }))).toBeNull();
    expect(stageOf(shellFixture({ snoozedUntil: at(HOUR), snoozedAt: at(-MINUTE) }))).toBeNull();
    expect(stageOf(shellFixture({ archivedAt: at(-MINUTE) }))).toBeNull();
    expect(stageOf(shellFixture({ latestRunId: null }))).toBeNull();
    expect(
      stageOf(
        shellFixture({ providerInstanceId: instanceId(ASKI_INSTANCE_ID), pinnedAt: at(-HOUR) }),
      ),
    ).toBeNull();
  });

  it("lists the newest first, so a Cell keeps its row as its stage changes", () => {
    const older = shellFixture({ id: "thread-older", createdAt: at(-2 * HOUR) });
    const newer = shellFixture({
      id: "thread-newer",
      createdAt: at(-30 * MINUTE),
      status: "running",
      activeRunId: runId("run-9"),
    });
    const cells = standingsOf([older, newer], [], new Map(), NOW);
    expect(cells.map((cell) => cell.threadId)).toEqual(["thread-newer", "thread-older"]);
  });
});
