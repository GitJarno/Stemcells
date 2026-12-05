import { assert, it } from "@effect/vitest";
import * as Clock from "effect/Clock";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Queue from "effect/Queue";
import * as Stream from "effect/Stream";
import * as TestClock from "effect/testing/TestClock";

import type { Changed, InFlight, NeedsSource, RequestDetail, Shell } from "../upstream/needs.ts";
import {
  HOUR,
  MINUTE,
  NOW,
  at,
  pendingRequest,
  runId,
  shellFixture,
  threadId,
} from "../upstream/needs.fixture.ts";
import { judgementOf, type Judged } from "../ledger/facts.ts";
import type { RunRecords } from "./evidence.ts";
import { make, type NeedsList } from "./Needs.ts";

/** A source over shells the test edits, with the changes it announces. */
const fakeSource = Effect.gen(function* () {
  const shells = new Map<string, Shell>();
  const replies = new Map<string, string>();
  const tools = new Map<string, InFlight["tool"]>();
  const recorded = new Map<string, RunRecords>();
  /** The event log's latest settle by hand of each thread. */
  const logged = new Map<string, number>();
  const changes = yield* Queue.unbounded<ReadonlyArray<Changed>>();
  const counts = { snapshots: 0, requestReads: 0, replyReads: 0, recordReads: 0 };
  let failNextRead = false;
  const detail = (id: string): RequestDetail => ({
    id,
    prompt: "pnpm test",
    appName: null,
    reason: null,
    fullAccessOverride: null,
    options: [],
    questions: [],
    responseMode: null,
    capability: "live",
  });
  const source: NeedsSource = {
    ready: Effect.void,
    snapshot: Effect.sync(() => {
      counts.snapshots++;
      return { shells: [...shells.values()], sequence: 0 };
    }),
    changedThreads: () => Stream.fromQueue(changes),
    handSettles: (ids) =>
      Effect.sync(() =>
        ids.flatMap((id) => (logged.has(id) ? [{ threadId: id, at: logged.get(id)! }] : [])),
      ),
    shell: (threadId) =>
      Effect.suspend(() => {
        if (!failNextRead) return Effect.succeed(shells.get(threadId) ?? null);
        failNextRead = false;
        return Effect.die("the projection is gone");
      }),
    request: (threadId, requestId) =>
      Effect.sync(() => {
        counts.requestReads++;
        const pending = shells.get(threadId)?.pendingRuntimeRequest;
        return pending?.id === requestId ? detail(requestId) : null;
      }),
    plan: () => Effect.succeed(null),
    reply: (threadId) =>
      Effect.sync(() => {
        counts.replyReads++;
        return replies.get(threadId) ?? null;
      }),
    inFlight: (threadId) => Effect.succeed({ tool: tools.get(threadId) ?? null }),
    records: (threadId) =>
      Effect.sync(() => {
        counts.recordReads++;
        return recorded.get(threadId) ?? { told: [], ran: [], files: [] };
      }),
    autoResume: Effect.succeed(false),
  };
  const put = (shell: Shell) => shells.set(shell.id, shell);
  /** The Cells' own work changed these threads. */
  const announce = (...ids: string[]) =>
    Queue.offer(
      changes,
      ids.map((id) => ({ threadId: threadId(id), lively: true })),
    );
  /** The person's hand changed this thread: a visit, a snooze. */
  const touch = (id: string) => Queue.offer(changes, [{ threadId: threadId(id), lively: false }]);
  const settleByHand = (id: string, at: number) =>
    Queue.offer(changes, [{ threadId: threadId(id), lively: false, settledByHandAt: at }]);
  return {
    source,
    put,
    announce,
    counts,
    replies,
    tools,
    recorded,
    logged,
    touch,
    settleByHand,
    failNext: () => (failNextRead = true),
  };
});

const asking = (id: string, ago: number) =>
  shellFixture({ id, pendingRuntimeRequest: pendingRequest("command", { id: `${id}-ask`, ago }) });

const numbered = (list: NeedsList) => list.needs.map((need) => `${need.number} ${need.threadId}`);

/**
 * The first list the service publishes that passes `check`, moving the clock
 * a second at a time meanwhile for the service's own timers.
 */
const listWhere = (changes: Stream.Stream<NeedsList>, check: (list: NeedsList) => boolean) =>
  Effect.raceFirst(
    changes.pipe(Stream.filter(check), Stream.runHead, Effect.map(Option.getOrThrow)),
    Effect.forever(TestClock.adjust("1 second")),
  );

it.effect("publishes the asking Cells, then follows each change without moving a number", () =>
  Effect.scoped(
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW);
      const fake = yield* fakeSource;
      fake.put(asking("floof", 10 * MINUTE));
      fake.put(asking("bongo", 5 * MINUTE));
      fake.put(shellFixture({ id: "pip" }));
      const needs = yield* make(fake.source);

      assert.deepStrictEqual(numbered(yield* needs.list), ["1 floof", "2 bongo"]);
      assert.strictEqual((yield* needs.list).needs[0]?.request?.prompt, "pnpm test");

      fake.put(shellFixture({ id: "floof" }));
      fake.put(asking("pip", MINUTE));
      yield* fake.announce("floof", "pip");
      const after = yield* listWhere(needs.changes, (list) => list.needs[0]?.threadId === "bongo");
      assert.deepStrictEqual(numbered(after), ["2 bongo", "3 pip"]);
      // Bongo's ask was read once, though the list was derived twice.
      assert.strictEqual(fake.counts.requestReads, 3);
    }),
  ),
);

it.effect("starts over from a snapshot after a failed read, keeping the numbers", () =>
  Effect.scoped(
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW);
      const fake = yield* fakeSource;
      fake.put(asking("floof", 10 * MINUTE));
      fake.put(asking("bongo", 5 * MINUTE));
      const needs = yield* make(fake.source);
      yield* needs.list;

      fake.failNext();
      fake.put(shellFixture({ id: "floof" }));
      yield* fake.announce("floof");
      const after = yield* listWhere(needs.changes, (list) => list.needs.length === 1);
      assert.deepStrictEqual(numbered(after), ["2 bongo"]);
      assert.strictEqual(fake.counts.snapshots, 2);
    }),
  ),
);

it.effect("puts a snoozed Cell's ask off, back with its number when the snooze ends", () =>
  Effect.scoped(
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW);
      const fake = yield* fakeSource;
      fake.put(
        shellFixture({
          id: "otter",
          status: "failed",
          lastErrorClass: "transport_error",
          latestRunCompletedAt: at(-HOUR),
          snoozedAt: at(-30 * MINUTE),
          snoozedUntil: at(30 * MINUTE),
        }),
      );
      fake.put(asking("bongo", MINUTE));
      const needs = yield* make(fake.source);
      const first = yield* needs.list;
      assert.deepStrictEqual(numbered(first), ["2 bongo"]);
      assert.deepStrictEqual(
        first.later.map((need) => [need.number, need.threadId, need.kind, need.until]),
        [[1, "otter", "failed", "2026-10-21T12:30:00.000Z"]],
      );

      // With no event to say so.
      const woke = yield* listWhere(needs.changes, (list) => list.needs.length === 2);
      assert.deepStrictEqual(numbered(woke), ["1 otter", "2 bongo"]);
      assert.deepStrictEqual(woke.later, []);
    }),
  ),
);

const working = (id: string) =>
  shellFixture({ id, status: "running", activeRunId: runId("run-2"), latestRunId: runId("run-2") });

it.effect(
  "makes a card of a finished reply that asks, and none of a report, which takes no number",
  () =>
    Effect.scoped(
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW);
        const fake = yield* fakeSource;
        fake.put(shellFixture({ id: "pip" }));
        fake.replies.set("pip", "Fixed the test and pushed. CI is green.");
        fake.put(shellFixture({ id: "floof" }));
        fake.replies.set("floof", "The fix is in.\n\nWant me to push it?");
        fake.put(asking("bongo", MINUTE));
        const needs = yield* make(fake.source);

        const list = yield* needs.list;
        assert.deepStrictEqual(numbered(list), ["1 floof", "2 bongo"]);
        const floof = list.needs.find((need) => need.threadId === "floof");
        assert.deepStrictEqual(floof?.prose, {
          runId: "run-1",
          cue: "offer",
          text: "Want me to push it?",
          steps: [],
          next: null,
          lead: "The fix is in.",
        });

        // Each reply is read once for its run, though the list is derived again.
        yield* fake.announce("bongo");
        yield* listWhere(needs.changes, () => true);
        assert.strictEqual(fake.counts.replyReads, 2);
      }),
    ),
);

it.effect(
  "drops a skipped ask on every screen, leaves its Cell awake, and asks again next run",
  () =>
    Effect.scoped(
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW);
        const fake = yield* fakeSource;
        fake.put(shellFixture({ id: "floof" }));
        fake.replies.set("floof", "The fix is in.\n\nWant me to push it?");
        fake.put(asking("bongo", MINUTE));
        let kept: ReadonlyArray<string> = [];
        const file = {
          load: Effect.sync(() => kept),
          save: (keys: ReadonlyArray<string>) => Effect.sync(() => void (kept = keys)),
        };
        const needs = yield* make(fake.source, file);
        const key = (yield* needs.list).needs.find((need) => need.threadId === "floof")!.key;

        yield* needs.skip(key);
        const after = yield* listWhere(needs.changes, (list) => list.needs.length === 1);
        assert.deepStrictEqual(numbered(after), ["2 bongo"]);
        const floof = after.cells.find((cell) => cell.threadId === "floof");
        assert.strictEqual(floof?.stage, "done");
        assert.deepStrictEqual(kept, [key]);

        // A restart reads the skip back.
        const cells = (list: NeedsList) => list.needs.map((need) => need.threadId);
        const restarted = yield* Effect.scoped(
          Effect.flatMap(make(fake.source, file), (n) => n.list),
        );
        assert.deepStrictEqual(cells(restarted), ["bongo"]);

        // Its next run's ask is a new one.
        fake.put(shellFixture({ id: "floof", latestRunId: runId("run-2") }));
        yield* fake.announce("floof");
        const next = yield* listWhere(needs.changes, (list) => list.needs.length === 2);
        assert.deepStrictEqual(cells(next), ["bongo", "floof"]);
      }),
    ),
);

it.effect(
  "marks a run quiet past 12 minutes as stuck, and clears it at the next sign of life",
  () =>
    Effect.scoped(
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW);
        const fake = yield* fakeSource;
        fake.put(working("otter"));
        const needs = yield* make(fake.source);
        assert.deepStrictEqual(numbered(yield* needs.list), []);

        const stuck = yield* listWhere(needs.changes, (list) => list.needs.length === 1);
        assert.strictEqual(stuck.needs[0]?.kind, "stuck");
        assert.deepStrictEqual(stuck.needs[0]?.stuck, {
          runId: "run-2",
          quietSince: "2026-10-21T12:00:00.000Z",
          tool: null,
        });

        // Opening its chat is the person's hand, not the Cell's life: the card stays.
        yield* fake.touch("otter");
        yield* TestClock.adjust("2 minutes");
        assert.deepStrictEqual(numbered(yield* needs.list), ["1 otter"]);

        yield* fake.announce("otter");
        const heard = yield* listWhere(needs.changes, (list) => list.needs.length === 0);
        assert.deepStrictEqual(numbered(heard), []);
      }),
    ),
);

it.effect("gives a run with a tool call in flight 30 minutes before it is stuck", () =>
  Effect.scoped(
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW);
      const fake = yield* fakeSource;
      fake.put(working("otter"));
      fake.tools.set("otter", { title: "Run tests", command: "pnpm test:migrate" });
      const needs = yield* make(fake.source);

      const stuck = yield* listWhere(needs.changes, (list) => list.needs.length === 1);
      const quiet = Date.parse(stuck.needs[0]?.since ?? "");
      assert.strictEqual(quiet, NOW);
      assert.isAtLeast((yield* Clock.currentTimeMillis) - NOW, 30 * MINUTE);
      assert.deepStrictEqual(stuck.needs[0]?.stuck?.tool, {
        title: "Run tests",
        command: "pnpm test:migrate",
      });
    }),
  ),
);

it.effect(
  "lists each settled Cell's latest settle by hand for a day, for a phone away meanwhile",
  () =>
    Effect.scoped(
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW);
        const fake = yield* fakeSource;
        fake.put(shellFixture({ id: "otter", settledAt: at(0) }));
        fake.put(shellFixture({ id: "pip", settledAt: at(0) }));
        const needs = yield* make(fake.source);
        assert.deepStrictEqual((yield* needs.list).settles, []);

        yield* fake.settleByHand("otter", NOW - MINUTE);
        yield* fake.settleByHand("otter", NOW);
        yield* fake.settleByHand("pip", NOW);
        const settled = yield* listWhere(needs.changes, (list) => list.settles?.length === 2);
        assert.deepStrictEqual(settled.settles, [
          { threadId: "otter", at: "2026-10-21T12:00:00.000Z" },
          { threadId: "pip", at: "2026-10-21T12:00:00.000Z" },
        ]);

        // Unsettled on another device: nothing closes for it any more.
        fake.put(shellFixture({ id: "pip" }));
        yield* fake.touch("pip");
        yield* listWhere(needs.changes, (list) => list.settles?.length === 1);

        yield* TestClock.adjust("23 hours");
        assert.deepStrictEqual((yield* needs.list).settles?.length, 1);
        yield* TestClock.adjust("1 hour");
        yield* listWhere(needs.changes, (list) => list.settles?.length === 0);
      }),
    ),
);

it.effect("reads the day's settles by hand back from the event log after a restart", () =>
  Effect.scoped(
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW);
      const fake = yield* fakeSource;
      fake.put(shellFixture({ id: "otter", settledAt: at(-HOUR) }));
      // Its latest settle was upstream's own: the log has none by hand.
      fake.put(shellFixture({ id: "pip", settledAt: at(-HOUR) }));
      fake.put(shellFixture({ id: "old", settledAt: at(-25 * HOUR) }));
      fake.logged.set("otter", NOW - HOUR);
      fake.logged.set("old", NOW - 25 * HOUR);
      const needs = yield* make(fake.source);
      assert.deepStrictEqual((yield* needs.list).settles, [
        { threadId: "otter", at: "2026-10-21T11:00:00.000Z" },
      ]);
    }),
  ),
);

it.effect(
  "stands a done Cell on what its run shows, and follows its pull request without a second read",
  () =>
    Effect.scoped(
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW);
        const fake = yield* fakeSource;
        const link = (checksState: "pending" | "passing") => ({
          host: "github.com",
          repository: "example/harbor",
          number: 12,
          url: "https://github.com/example/harbor/pull/12",
          source: "agent" as const,
          linkedAt: "2026-10-21T11:00:00.000Z",
          snapshot: {
            state: "open" as const,
            title: "Header tokens",
            headBranch: "header-tokens",
            baseBranch: "main",
            isDraft: false,
            updatedAt: null,
            syncedAt: "2026-10-21T11:30:00.000Z",
            checksState,
          },
          stack: null,
        });
        fake.put(shellFixture({ id: "pip", pullRequests: [link("pending")] }));
        fake.replies.set("pip", "Moved the tokens.\n\n**Done:** #12 is open");
        fake.recorded.set("pip", {
          told: [{ text: "Move the header tokens into the theme file, please", news: false }],
          ran: [{ command: "pnpm test", failed: true }],
          files: [{ path: "theme.css", additions: 12, deletions: 3 }],
        });
        fake.put(shellFixture({ id: "otter", status: "interrupted" }));
        const needs = yield* make(fake.source);

        const cells = new Map((yield* needs.list).cells.map((cell) => [cell.threadId, cell]));
        // A failed check outranks the Cell's own "Done".
        assert.deepStrictEqual(cells.get("pip")?.landing, {
          verdict: "short",
          proof: "check-failed",
        });
        assert.strictEqual(
          cells.get("pip")?.brief?.goal,
          "Move the header tokens into the theme file, please",
        );
        assert.deepStrictEqual(cells.get("pip")?.brief?.changed, {
          files: 1,
          additions: 12,
          deletions: 3,
        });
        // A run stopped by hand used to read as done with nothing to say.
        assert.deepStrictEqual(cells.get("otter")?.landing, { verdict: "short", proof: "stopped" });

        fake.put(shellFixture({ id: "pip", pullRequests: [link("passing")] }));
        yield* fake.touch("pip");
        const after = yield* listWhere(needs.changes, (list) =>
          list.cells.some((cell) => cell.brief?.pullRequest?.checks === "passing"),
        );
        assert.strictEqual(after.cells.length, 2);
        assert.strictEqual(fake.counts.recordReads, 1);
      }),
    ),
);

it.effect("hands each done Cell's judged landing to the ledger, with the run it judges", () =>
  Effect.scoped(
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW);
      const fake = yield* fakeSource;
      fake.put(shellFixture({ id: "pip" }));
      fake.replies.set("pip", "Fixed the header.\n\n**Done:** the tests pass");
      fake.recorded.set("pip", {
        told: [{ text: "Fix the header's spacing on small screens", news: false }],
        ran: [{ command: "pnpm test", failed: false }],
        files: [],
      });
      fake.put(shellFixture({ id: "wren" }));
      fake.replies.set("wren", "All set.\n\n**Done:** the copy is updated");
      fake.put(shellFixture({ id: "otter", status: "interrupted" }));
      const handed: Array<ReadonlyArray<Judged>> = [];
      const needs = yield* make(fake.source, undefined, (judged) =>
        Effect.sync(() => void handed.push(judged)),
      );
      yield* needs.list;

      const judged = new Map(handed.at(-1)!.map((each) => [each.threadId, each]));
      assert.deepStrictEqual(judged.get("pip"), {
        threadId: "pip",
        runId: "run-1",
        landedAt: DateTime.formatIso(at(-10 * MINUTE)),
        landing: { verdict: "shown", proof: "checks-clean" },
        acted: "answered",
        pending: false,
      });
      // On its word alone, and worked on nothing: handed in, and the ledger keeps nothing of it.
      assert.deepStrictEqual(judged.get("wren")?.landing, { verdict: "claimed", proof: "word" });
      // A run stopped by hand didn't land.
      assert.isFalse(judged.has("otter"));
    }),
  ),
);

it.effect("hands the ledger no proof for a Cell's answer after its pull request merged", () =>
  Effect.scoped(
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW);
      const fake = yield* fakeSource;
      const merged = {
        host: "github.com",
        repository: "example/harbor",
        number: 12,
        url: "https://github.com/example/harbor/pull/12",
        source: "agent" as const,
        linkedAt: "2026-10-21T11:00:00.000Z",
        snapshot: {
          state: "merged" as const,
          title: "Header tokens",
          headBranch: "header-tokens",
          baseBranch: "main",
          isDraft: false,
          updatedAt: null,
          syncedAt: "2026-10-21T11:30:00.000Z",
          checksState: "passing" as const,
        },
        stack: null,
      };
      // The run that made the pull request: it changed a file and merged it.
      fake.put(shellFixture({ id: "pip", pullRequests: [merged] }));
      fake.replies.set("pip", "Merged it.\n\n**Done:** #12 is merged");
      fake.recorded.set("pip", {
        told: [{ text: "Move the header tokens into the theme file, please", news: false }],
        ran: [
          { command: "git push -u origin header-tokens", failed: false },
          { command: "/bin/zsh -lc 'gh pr merge 12 --squash'", failed: false },
        ],
        files: [{ path: "theme.css", additions: 12, deletions: 3 }],
      });
      // A later run in a Cell whose pull request merged: a question answered, nothing changed.
      fake.put(shellFixture({ id: "wren", pullRequests: [merged] }));
      fake.replies.set("wren", "It uses the theme's tokens.\n\n**Done:** answered");
      fake.recorded.set("wren", {
        told: [{ text: "Which tokens does the header read from now?", news: false }],
        ran: [{ command: "git log --oneline -5", failed: false }],
        files: [],
      });
      const handed: Array<ReadonlyArray<Judged>> = [];
      const needs = yield* make(fake.source, undefined, (judged) =>
        Effect.sync(() => void handed.push(judged)),
      );
      const cells = new Map((yield* needs.list).cells.map((cell) => [cell.threadId, cell]));
      // The screen still stands both on the merged pull request: it is the Cell's, and merged.
      assert.deepStrictEqual(cells.get("wren")?.landing, { verdict: "shown", proof: "pr-merged" });

      const kept = handed.at(-1)!.flatMap(judgementOf);
      assert.deepStrictEqual(
        kept.map((fact) => fact.key),
        ["proven:run-1"],
      );
      assert.strictEqual(kept[0]?.threadId, "pip");
    }),
  ),
);
