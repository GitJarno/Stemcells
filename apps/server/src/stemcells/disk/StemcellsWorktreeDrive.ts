import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";

import * as UpstreamDisk from "../upstream/disk.ts";
import * as UpstreamDiskWarn from "../upstream/diskWarn.ts";
import * as StemcellsDrives from "./StemcellsDrives.ts";
import {
  canHoldWorktrees,
  decodeWorktreeDrive,
  encodeWorktreeDrive,
  MIN_WORKTREE_DRIVE_FREE_BYTES,
  worktreeDriveFile,
  worktreeDrivePath,
  worktreeDriveRelative,
  type WorktreeDriveRecord,
} from "./worktreeDrive.ts";
import { externalVolumeMount, isVolumeMounted } from "./worktreeVolume.ts";

// Keeps new worktrees on a chosen external drive, remembered by volume UUID so renaming the
// drive follows it, while keeping upstream's `worktreesDirectory` setting authoritative.

export class WorktreeDriveError extends Schema.TaggedError<WorktreeDriveError>()(
  "WorktreeDriveError",
  {
    /** What the person reads. */
    reason: Schema.String,
    cause: Schema.optional(Schema.Defect()),
  },
) {
  override get message(): string {
    return this.reason;
  }
}

const fail = (reason: string, cause?: unknown) =>
  Effect.fail(new WorktreeDriveError({ reason, ...(cause === undefined ? {} : { cause }) }));

export interface EligibleWorktreeDrive {
  readonly id: string;
  readonly name: string;
  readonly free: number;
  readonly total: number;
  readonly detail: string | null;
  readonly slowLink: boolean;
}

export interface WorktreeDriveStatus {
  /** "startup": default home folder; "drive": managed external drive; "custom": hand-typed path. */
  readonly where: "startup" | "drive" | "custom";
  /** Configured `worktreesDirectory`, or null when using the startup drive's default. */
  readonly path: string | null;
  readonly drive?: {
    readonly id: string;
    readonly name: string;
    readonly connected: boolean;
    readonly slowLink: boolean;
    readonly free: number | null;
  };
  /** True when the configured external drive is disconnected and new worktrees fall back here. */
  readonly fallbackActive: boolean;
  /** True when the active external mount path contains spaces. */
  readonly spaceInPath: boolean;
  readonly eligibleDrives: ReadonlyArray<EligibleWorktreeDrive>;
}

export class StemcellsWorktreeDrive extends Context.Service<
  StemcellsWorktreeDrive,
  {
    readonly status: () => Effect.Effect<WorktreeDriveStatus>;
    /** Points new worktrees at `driveId`, or back to the startup drive when `driveId` is null. */
    readonly choose: (
      driveId: string | null,
    ) => Effect.Effect<WorktreeDriveStatus, WorktreeDriveError>;
  }
>()("t3/stemcells/disk/StemcellsWorktreeDrive") {}

export const makeWorktreeDrive = Effect.fn("StemcellsWorktreeDrive.make")(function* (options: {
  readonly file: string;
  readonly platform: NodeJS.Platform;
  readonly drives: StemcellsDrives.StemcellsDrives["Service"];
  readonly store: UpstreamDisk.WorktreesDirectoryStore;
  readonly isMounted?: (mount: string) => boolean;
}) {
  const { file, platform, drives, store } = options;
  const checkMounted = options.isMounted ?? ((mount: string) => isVolumeMounted(mount));
  const fs = yield* FileSystem.FileSystem;
  const lock = yield* Semaphore.make(1);

  let record: WorktreeDriveRecord | null = yield* fs.readFileString(file).pipe(
    Effect.flatMap(decodeWorktreeDrive),
    Effect.orElseSucceed(() => null),
  );

  const saveRecord = Effect.fn("StemcellsWorktreeDrive.saveRecord")(
    function* (next: WorktreeDriveRecord | null) {
      if (next === null) {
        yield* fs.remove(file, { force: true });
        record = null;
        return;
      }
      const temporary = `${file}.tmp`;
      yield* fs.makeDirectory(file.slice(0, file.lastIndexOf("/")), { recursive: true });
      yield* fs.writeFileString(temporary, encodeWorktreeDrive(next));
      yield* fs.rename(temporary, file);
      record = next;
    },
    Effect.mapError(
      (cause) =>
        new WorktreeDriveError({
          reason: "Couldn't save the worktree drive choice.",
          cause,
        }),
    ),
  );

  const listEligible = Effect.fn("StemcellsWorktreeDrive.listEligible")(function* () {
    const all = yield* drives.list();
    const candidates = all.filter((drive) => drive.role !== "startup");
    const places: Array<StemcellsDrives.DrivePlace> = [];
    const eligible: Array<EligibleWorktreeDrive> = [];
    for (const drive of candidates) {
      const place = yield* drives.place(drive.id);
      if (place === null) continue;
      places.push(place);
      const fit = canHoldWorktrees({
        platform,
        filesystem: place.filesystem,
        owners: place.owners,
      });
      if (!fit.ok) continue;
      eligible.push({
        id: place.drive.id,
        name: place.drive.name,
        free: place.drive.free,
        total: place.drive.total,
        detail: place.drive.detail,
        slowLink: place.slowLink === true,
      });
    }
    return { places, eligible };
  });

  const status = Effect.fn("StemcellsWorktreeDrive.status")(
    function* (): Effect.fn.Return<WorktreeDriveStatus> {
      const configured = (yield* store.get()).trim();
      const { places, eligible } = yield* listEligible();

      if (configured === "") {
        return {
          where: "startup",
          path: null,
          fallbackActive: false,
          spaceInPath: false,
          eligibleDrives: eligible,
        };
      }

      if (record !== null && record.path === configured) {
        const connectedPlace = places.find((place) => place.drive.id === record!.driveId) ?? null;
        if (connectedPlace !== null) {
          const expectedPath = worktreeDrivePath(connectedPlace.mount, record.relative);
          // If the volume was renamed while unplugged or mounted, follow its UUID to the new path.
          if (expectedPath !== record.path || connectedPlace.drive.name !== record.driveName) {
            const updated: WorktreeDriveRecord = {
              ...record,
              driveName: connectedPlace.drive.name,
              path: expectedPath,
            };
            yield* lock
              .withPermit(
                Effect.gen(function* () {
                  if (expectedPath !== record?.path) {
                    yield* fs.makeDirectory(expectedPath, { recursive: true });
                    yield* store.set(expectedPath);
                  }
                  yield* saveRecord(updated);
                }),
              )
              .pipe(Effect.ignore);
          }
          const activePath = record?.path ?? expectedPath;
          return {
            where: "drive",
            path: activePath,
            drive: {
              id: connectedPlace.drive.id,
              name: connectedPlace.drive.name,
              connected: true,
              slowLink: connectedPlace.slowLink === true,
              free: connectedPlace.drive.free,
            },
            fallbackActive: false,
            spaceInPath: connectedPlace.mount.includes(" "),
            eligibleDrives: eligible,
          };
        }
        return {
          where: "drive",
          path: configured,
          drive: {
            id: record.driveId,
            name: record.driveName,
            connected: false,
            slowLink: false,
            free: null,
          },
          fallbackActive: true,
          spaceInPath: configured.includes(" "),
          eligibleDrives: eligible,
        };
      }

      // Hand-typed path in Settings › Worktrees: still detect if it sits on a mounted/unmounted drive.
      const mount = externalVolumeMount(configured, platform);
      const matchingPlace =
        mount === null ? null : (places.find((place) => place.mount === mount) ?? null);
      const fallbackActive = mount !== null && matchingPlace === null && !checkMounted(mount);
      return {
        where: "custom",
        path: configured,
        ...(matchingPlace === null
          ? {}
          : {
              drive: {
                id: matchingPlace.drive.id,
                name: matchingPlace.drive.name,
                connected: true,
                slowLink: matchingPlace.slowLink === true,
                free: matchingPlace.drive.free,
              },
            }),
        fallbackActive,
        spaceInPath: mount !== null && mount.includes(" "),
        eligibleDrives: eligible,
      };
    },
  );

  const choose = Effect.fn("StemcellsWorktreeDrive.choose")(function* (driveId: string | null) {
    yield* lock.withPermit(
      Effect.gen(function* () {
        if (driveId === null) {
          yield* store.set("").pipe(
            Effect.mapError(
              (cause) =>
                new WorktreeDriveError({
                  reason: "Couldn't update the worktree location setting.",
                  cause,
                }),
            ),
          );
          yield* saveRecord(null);
          return;
        }

        const place = yield* drives.place(driveId);
        if (place === null) {
          return yield* fail("That drive isn't connected anymore.");
        }
        const fit = canHoldWorktrees({
          platform,
          filesystem: place.filesystem,
          owners: place.owners,
        });
        if (!fit.ok) return yield* fail(fit.reason);
        if (place.drive.free < MIN_WORKTREE_DRIVE_FREE_BYTES) {
          return yield* fail(`${place.drive.name} has less than 2 GB free.`);
        }
        const machine = (yield* drives.machine()) ?? "default";
        const relative = worktreeDriveRelative(machine);
        const targetPath = worktreeDrivePath(place.mount, relative);

        yield* fs.makeDirectory(targetPath, { recursive: true }).pipe(
          Effect.mapError(
            (cause) =>
              new WorktreeDriveError({
                reason: `Couldn't create the worktrees folder on ${place.drive.name}. Check its permissions.`,
                cause,
              }),
          ),
        );
        yield* fs.access(targetPath, { writable: true }).pipe(
          Effect.mapError(
            (cause) =>
              new WorktreeDriveError({
                reason: `Can't write to ${place.drive.name}. Check its permissions.`,
                cause,
              }),
          ),
        );

        const next: WorktreeDriveRecord = {
          version: 1,
          driveId: place.drive.id,
          driveName: place.drive.name,
          relative,
          path: targetPath,
          chosenAt: yield* Clock.currentTimeMillis,
        };
        yield* store.set(targetPath).pipe(
          Effect.mapError(
            (cause) =>
              new WorktreeDriveError({
                reason: "Couldn't save the new worktree location.",
                cause,
              }),
          ),
        );
        yield* saveRecord(next);
      }),
    );
    return yield* status();
  });

  return StemcellsWorktreeDrive.of({ status, choose });
});

export const layer = Layer.effect(
  StemcellsWorktreeDrive,
  Effect.gen(function* () {
    const stateDir = yield* UpstreamDiskWarn.diskStateDir;
    const platform = yield* UpstreamDisk.HostPlatform;
    const drives = yield* StemcellsDrives.StemcellsDrives;
    const store = yield* UpstreamDisk.worktreesDirectoryStore;
    return yield* makeWorktreeDrive({
      file: worktreeDriveFile(stateDir),
      platform,
      drives,
      store,
    });
  }),
);
