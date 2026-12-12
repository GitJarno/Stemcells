// oxlint-disable effecttsgo/node-builtin-import -- Contract test over real temp directory.
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

import { it } from "@effect/vitest";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { afterEach, describe, expect } from "vite-plus/test";

import { canStageSqliteExternally, withExternalSqliteStaging } from "./dbStaging.ts";

// Pins the `apps/server/src/persistence/DatabaseMaintenance.ts` external SQLite staging seam:
// respects an explicit user SQLITE_TMPDIR and never disrupts normal VACUUM when disk space allows.

const tempDirs: Array<string> = [];
const freshDir = () => {
  const dir = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "stemcells-db-contract-"));
  tempDirs.push(dir);
  return dir;
};

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    NodeFS.rmSync(dir, { recursive: true, force: true });
  }
});

describe("DatabaseMaintenance external staging seam contract", () => {
  it.effect("never overrides an explicit SQLITE_TMPDIR", () =>
    Effect.gen(function* () {
      const dir = freshDir();
      const dbPath = NodePath.join(dir, "statev2.sqlite");
      const envLayer = Layer.mergeAll(
        Layer.succeed(HostProcess.Platform, "darwin"),
        Layer.succeed(HostProcess.Environment, { SQLITE_TMPDIR: "/custom/tmp" }),
      );

      const canStage = yield* canStageSqliteExternally(dbPath, 1024 ** 3).pipe(
        Effect.provide(envLayer),
      );
      expect(canStage).toBe(false);

      const ran = yield* withExternalSqliteStaging(dbPath, 1024 ** 3, Effect.succeed("ok")).pipe(
        Effect.provide(envLayer),
      );
      expect(ran).toBe("ok");
    }),
  );
});
