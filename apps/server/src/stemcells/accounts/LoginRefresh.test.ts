import { assert, describe, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Queue from "effect/Queue";
import * as Stream from "effect/Stream";

import type { ClaudeLogin } from "../limitResume/login.ts";
import * as LoginRefresh from "./LoginRefresh.ts";
import { watchLoginMarks } from "./loginChanges.ts";

const login = (configDir: string): ClaudeLogin => ({ binaryPath: "claude", env: {}, configDir });

describe("a Claude sign-in changed outside the app", () => {
  it.effect("reads again every instance on that login, and only those", () =>
    Effect.gen(function* () {
      // Aski's instance and the default one share the default folder.
      const instances = new Map([
        ["claudeAgent", login("/home/.claude")],
        ["aski", login("/home/.claude")],
        ["work", login("/home/.claude-work")],
      ]);
      const marks = new Map([
        ["/home/.claude", "keychain:1|-"],
        ["/home/.claude-work", "keychain:7|-"],
      ]);
      const refreshed: Array<string> = [];
      // Each pull of the next tick comes after the look before it finished.
      const ticks = yield* Queue.unbounded<void>();
      const pulled = yield* Queue.unbounded<void>();
      const nextTick = Queue.offer(pulled, undefined).pipe(Effect.andThen(Queue.take(ticks)));
      yield* LoginRefresh.make(
        {
          platform: "darwin",
          logins: Effect.succeed(instances),
          refresh: (instanceId) => Effect.sync(() => refreshed.push(instanceId)),
        },
        watchLoginMarks(async (watched) => marks.get(watched.configDir)!),
        Stream.fromEffectRepeat(nextTick),
      );
      const look = Queue.offer(ticks, undefined).pipe(Effect.andThen(Queue.take(pulled)));
      yield* Queue.take(pulled);

      yield* look;
      assert.deepStrictEqual(refreshed, [], "the first look only learns the marks");

      marks.set("/home/.claude", "keychain:2|-");
      yield* look;
      assert.deepStrictEqual(refreshed.toSorted(), ["aski", "claudeAgent"]);

      yield* look;
      assert.strictEqual(refreshed.length, 2, "an unmoved mark reads nothing again");
    }).pipe(Effect.scoped),
  );
});
