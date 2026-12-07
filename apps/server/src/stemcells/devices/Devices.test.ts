import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as TestClock from "effect/testing/TestClock";

import type { EarlierDevice } from "../../../../../stemcells/devices/devices.ts";
import { openLedgerFile } from "../upstream/ledger.ts";
import type { DevicesSource, EarlierMessage } from "../upstream/sent.ts";
import { make } from "./Devices.ts";
import { hear } from "./heard.ts";

const NOW = Date.parse("2026-12-05T10:00:00Z");

/** A source over chats the test fills, on a file of its own. */
const fakeSource = (
  file: string,
  earlier: ReadonlyArray<EarlierMessage>,
  names: ReadonlyArray<EarlierDevice>,
) => {
  const reads: string[] = [];
  const source: DevicesSource = {
    ready: Effect.void,
    open: openLedgerFile(file),
    threadIdsAfter: (after, limit) =>
      Effect.succeed(
        [...new Set(earlier.map((message) => message.threadId))]
          .sort()
          .filter((id) => id > after)
          .slice(0, limit),
      ),
    earlierMessages: (threadIds, before) =>
      Effect.sync(() => {
        reads.push(before);
        return earlier.filter(
          (message) => threadIds.includes(message.threadId) && message.at < before,
        );
      }),
    earlierDevices: Effect.succeed(names),
  };
  return { source, reads };
};

const scratch = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  return path.join(yield* fs.makeTempDirectoryScoped(), "sent.sqlite");
});

it.layer(NodeServices.layer)("Devices", (it) => {
  it.effect(
    "keeps what it hears, reads the past once, and names the past by the person's entries",
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW);
        const file = yield* scratch;
        const { source, reads } = fakeSource(
          file,
          [
            { messageId: "m1", threadId: "a", at: "2026-11-20T09:00:00.000Z", kind: "mobile" },
            { messageId: "m2", threadId: "a", at: "2026-12-01T09:00:00.000Z", kind: "mobile" },
            { messageId: "m3", threadId: "b", at: "2026-12-02T09:00:00.000Z", kind: "computer" },
          ],
          [{ kind: "mobile", until: "2026-11-26T14:00:00Z", device: "Phone A" }],
        );
        const devices = yield* make(source);
        hear({
          messageId: "m4",
          threadId: "b",
          at: "2026-12-05T09:30:00.000Z",
          device: "Phone B",
          kind: "mobile",
          surface: "mobile",
        });
        hear({
          messageId: "m5",
          threadId: "b",
          at: "2026-12-05T09:40:00.000Z",
          device: "Mac",
          kind: "computer",
          surface: "desktop",
        });
        // The past is read once the server is ready and a while has passed.
        yield* TestClock.adjust("1 minute");
        const summary = yield* devices.summary({ days: 30, timeZone: "UTC" });
        assert.deepStrictEqual(
          summary.devices.map((device) => [device.name, device.count]),
          // A tie goes by name.
          [
            ["Mac", 2],
            ["Phone B", 2],
            ["Phone A", 1],
          ],
        );
        assert.strictEqual(summary.total, 5);
        // The past is what came before the server first listened.
        assert.deepStrictEqual(reads, ["2026-12-05T10:00:00.000Z"]);
        assert.strictEqual(summary.heardSince, "2026-12-05T10:00:00.000Z");
        assert.strictEqual(summary.firstDay, "2026-11-20");
      }).pipe(Effect.scoped),
  );

  it.effect("keeps its first start across restarts, and never reads the past twice", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW);
      const file = yield* scratch;
      const earlier: EarlierMessage[] = [
        { messageId: "m1", threadId: "a", at: "2026-12-01T09:00:00.000Z", kind: "computer" },
      ];
      yield* Effect.scoped(
        Effect.gen(function* () {
          yield* make(fakeSource(file, earlier, []).source);
          yield* TestClock.adjust("1 minute");
        }),
      );
      yield* TestClock.adjust("1 day");
      const again = fakeSource(file, earlier, []);
      const devices = yield* make(again.source);
      yield* TestClock.adjust("1 minute");
      const summary = yield* devices.summary({ days: 30, timeZone: "UTC" });
      assert.strictEqual(summary.heardSince, "2026-12-05T10:00:00.000Z");
      assert.deepStrictEqual(again.reads, []);
      assert.strictEqual(summary.total, 1);
      // No computer heard yet: the past one is named by its kind.
      assert.strictEqual(summary.devices[0]?.name, "Computer");
    }).pipe(Effect.scoped),
  );

  it.effect("returns 24 hourly buckets when queried at hour resolution", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW);
      const file = yield* scratch;
      const devices = yield* make(fakeSource(file, [], []).source);
      hear({
        messageId: "h1",
        threadId: "a",
        at: "2026-12-05T09:15:00.000Z",
        device: "Phone B",
        kind: "mobile",
        surface: "mobile",
      });
      yield* TestClock.adjust("1 second");
      const summary = yield* devices.summary({ days: 1, timeZone: "UTC", resolution: "hour" });
      assert.strictEqual(summary.hours?.length, 24);
      assert.strictEqual(summary.total, 1);
      assert.deepStrictEqual(summary.hours?.[22], {
        hourStart: "2026-12-05T09:00:00.000Z",
        counts: { "Phone B": 1 },
      });
    }).pipe(Effect.scoped),
  );
});
