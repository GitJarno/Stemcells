import * as Schema from "effect/Schema";

import { canHold, driveRelative } from "./moves.ts";

// Where new worktrees go when kept on an external drive: remembered by volume UUID so renaming the
// drive follows it, and unplugging falls back cleanly to the startup drive for new Cells while
// existing worktrees on the drive wait for it.

export const MIN_WORKTREE_DRIVE_FREE_BYTES = 2 * 1024 ** 3;

export const WorktreeDriveRecord = Schema.Struct({
  version: Schema.Literal(1),
  /** The drive's volume UUID (or device id on Linux). */
  driveId: Schema.String,
  driveName: Schema.String,
  /** Path on the drive relative to its mount: `Stemcells/<machine>/worktrees`. */
  relative: Schema.String,
  /** Full path written to upstream's `worktreesDirectory` setting. */
  path: Schema.String,
  chosenAt: Schema.Number,
});
export type WorktreeDriveRecord = typeof WorktreeDriveRecord.Type;

export const decodeWorktreeDrive = Schema.decodeUnknownEffect(
  Schema.fromJsonString(WorktreeDriveRecord),
);
export const encodeWorktreeDrive = (record: WorktreeDriveRecord) =>
  `${JSON.stringify(record, null, 2)}\n`;

export const worktreeDriveFile = (stateDir: string) => `${stateDir}/stemcells/worktree-drive.json`;

/** Where this machine's worktrees live on `mount`: `Stemcells/<machine>/worktrees`. */
export const worktreeDriveRelative = (machine: string) => driveRelative(machine, "worktrees");

export const worktreeDrivePath = (mount: string, relative: string) =>
  `${mount.replace(/\/+$/, "")}/${relative}`;

/**
 * Whether a non-startup drive can hold Git worktrees cleanly: on macOS, APFS or Mac OS Extended
 * with file ownership enabled (ExFAT and FAT lack symlinks, hardlinks and POSIX modes).
 */
export function canHoldWorktrees(input: {
  readonly platform: NodeJS.Platform;
  readonly filesystem: string | null;
  readonly owners: boolean | null;
}): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  if (input.platform !== "darwin") return { ok: true };
  if (!canHold(input.filesystem)) {
    return {
      ok: false,
      reason:
        "This drive isn't formatted as APFS or Mac OS Extended. Worktrees need symlinks and POSIX permissions.",
    };
  }
  if (input.owners === false) {
    return {
      ok: false,
      reason:
        'Turn off "Ignore ownership on this volume" in Finder\'s Get Info for this drive first.',
    };
  }
  return { ok: true };
}
