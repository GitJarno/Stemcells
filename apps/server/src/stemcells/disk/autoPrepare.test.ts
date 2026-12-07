import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";

import {
  autoPrepareFile,
  evaluateAutoPrepare,
  readAutoPrepare,
  writeAutoPrepareEnabled,
} from "./autoPrepare.ts";
import { warnFile, writeWarnBelow } from "./warn.ts";

const GB = 1e9;

it.layer(NodeServices.layer)("disk auto-prepare server persistence and evaluation", (it) => {
  it.effect("defaults off, launches once below threshold, respects recovery and cooldown", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const stateDir = yield* fs.makeTempDirectoryScoped({ prefix: "stemcells-auto-prepare-" });
      const file = autoPrepareFile(stateDir);

      // Default off
      assert.deepStrictEqual(yield* readAutoPrepare(file), {
        enabled: false,
        triggeredAtFree: null,
        triggeredAtMs: null,
      });

      let free = 14 * GB;
      let openCell = false;
      let nowMs = 1_700_000_000_000;
      let launches = 0;

      const env = {
        stateDir,
        readFreeBytes: () => Effect.succeed(free),
        hasOpenDiskCell: () => Effect.succeed(openCell),
        launchCleanupCell: () =>
          Effect.sync(() => {
            launches += 1;
            return true;
          }),
        now: () => nowMs,
      };

      yield* writeWarnBelow(warnFile(stateDir), 20 * GB);

      // Disabled: noop
      assert.strictEqual(yield* evaluateAutoPrepare(env), "noop");
      assert.strictEqual(launches, 0);

      // Turn on while already low: prepares immediately once
      yield* writeAutoPrepareEnabled(file, true);
      assert.strictEqual(yield* evaluateAutoPrepare(env), "prepared");
      assert.strictEqual(launches, 1);

      // Still low: does not duplicate
      free = 12 * GB;
      assert.strictEqual(yield* evaluateAutoPrepare(env), "noop");
      assert.strictEqual(launches, 1);

      // Recovers above 1.25x (25 GB): resets incident
      free = 26 * GB;
      assert.strictEqual(yield* evaluateAutoPrepare(env), "reset");
      assert.strictEqual((yield* readAutoPrepare(file)).triggeredAtFree, null);

      // Drops again within 24h cooldown: noop
      free = 15 * GB;
      assert.strictEqual(yield* evaluateAutoPrepare(env), "noop");
      assert.strictEqual(launches, 1);

      // Past cooldown, but an open Disk Cell already exists: noop
      nowMs += 25 * 60 * 60 * 1000;
      openCell = true;
      assert.strictEqual(yield* evaluateAutoPrepare(env), "noop");
      assert.strictEqual(launches, 1);

      // Once settled: prepares again
      openCell = false;
      assert.strictEqual(yield* evaluateAutoPrepare(env), "prepared");
      assert.strictEqual(launches, 2);
    }).pipe(Effect.scoped),
  );
});
