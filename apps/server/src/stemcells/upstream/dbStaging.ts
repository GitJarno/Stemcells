// oxlint-disable effecttsgo/node-builtin-import -- Needs statfs to check local free space before deciding to stage VACUUM externally.
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";

import {
  createExternalStagingDir,
  pickExternalStagingVolume,
  preferredExternalMounts,
  removeExternalStagingDir,
  setSqliteTempDirectory,
} from "../disk/dbStaging.ts";

// Seam for `apps/server/src/persistence/DatabaseMaintenance.ts`: when internal storage lacks
// 2× copyBytes for same-volume VACUUM (but has 1× copyBytes), stage SQLite's temp copy on a
// connected external volume via SQLite's temp directory so reclaim succeeds without risking data loss.

const freeBytesOf = (dir: string) =>
  Effect.tryPromise({
    try: () => NodeFSP.statfs(dir).then((stats) => Number(stats.bavail) * Number(stats.bsize)),
    catch: () => null,
  }).pipe(Effect.orElseSucceed(() => null));

/**
 * True when SQLite's VACUUM temp copy can be staged on a connected external volume for
 * `databasePath`. Returns false if the user explicitly set `SQLITE_TMPDIR`.
 */
export const canStageSqliteExternally = Effect.fn("StemcellsDbStaging.canStageSqliteExternally")(
  function* (databasePath: string, copyBytes: number) {
    const env = yield* HostProcess.Environment;
    if (env.SQLITE_TMPDIR !== undefined && env.SQLITE_TMPDIR !== "") return false;
    const platform = yield* HostProcess.Platform;
    const databaseDir = NodePath.dirname(databasePath);
    const preferred = yield* Effect.promise(() => preferredExternalMounts(databaseDir, platform));
    const chosen = yield* Effect.promise(() =>
      pickExternalStagingVolume({
        databaseDir,
        requiredBytes: copyBytes,
        platform,
        preferredMounts: preferred,
      }),
    );
    return chosen !== null;
  },
);

/**
 * Runs `effect` (the VACUUM step) with SQLite's temp directory pointed at a fresh folder on a
 * connected external volume when `SQLITE_TMPDIR` is unset and the database's volume has less
 * than `2 * copyBytes` free. Always restores the temp directory and deletes the staging folder.
 */
export const withExternalSqliteStaging = Effect.fn("StemcellsDbStaging.withExternalSqliteStaging")(
  function* <A, E, R>(databasePath: string, liveBytes: number, effect: Effect.Effect<A, E, R>) {
    const env = yield* HostProcess.Environment;
    if (env.SQLITE_TMPDIR !== undefined && env.SQLITE_TMPDIR !== "") {
      return yield* effect;
    }
    const platform = yield* HostProcess.Platform;
    const databaseDir = NodePath.dirname(databasePath);
    const copyBytes = Math.ceil(Math.max(0, liveBytes) * 1.1);
    const databaseFree = yield* freeBytesOf(databaseDir);
    if (databaseFree !== null && databaseFree >= 2 * copyBytes) {
      return yield* effect;
    }
    const preferred = yield* Effect.promise(() => preferredExternalMounts(databaseDir, platform));
    const chosen = yield* Effect.promise(() =>
      pickExternalStagingVolume({
        databaseDir,
        requiredBytes: copyBytes,
        platform,
        preferredMounts: preferred,
      }),
    );
    if (chosen === null) {
      return yield* effect;
    }
    return yield* Effect.acquireUseRelease(
      Effect.tryPromise({
        try: async () => {
          const dir = await createExternalStagingDir(chosen.mount);
          const restore = setSqliteTempDirectory(dir);
          return { dir, restore };
        },
        catch: () => null,
      }).pipe(
        Effect.tap((acquired) =>
          acquired === null
            ? Effect.void
            : Effect.logInfo("Staging SQLite VACUUM temp files on external volume", {
                mount: chosen.mount,
              }),
        ),
        Effect.orElseSucceed(() => null),
      ),
      () => effect,
      (acquired) =>
        acquired === null
          ? Effect.void
          : Effect.promise(async () => {
              acquired.restore();
              await removeExternalStagingDir(acquired.dir);
            }),
    );
  },
);
