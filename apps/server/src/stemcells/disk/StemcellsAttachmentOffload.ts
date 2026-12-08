// @effect-diagnostics nodeBuiltinImport:off - Needs statfs and atomic copy/unlink with readdir Dirents for fast streaming offload.
import * as Cause from "effect/Cause";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FiberSet from "effect/FiberSet";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";
import * as NodeCrypto from "node:crypto";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";

import * as UpstreamAttachments from "../upstream/attachments.ts";
import * as UpstreamDisk from "../upstream/disk.ts";
import * as UpstreamDiskWarn from "../upstream/diskWarn.ts";
import {
  attachmentsDrivePath,
  attachmentsDriveRelative,
  attachmentsOffloadFile,
  canHoldAttachments,
  clearOffloadLookupCache,
  decodeAttachmentOffload,
  encodeAttachmentOffload,
  isOffloadableAttachmentFile,
  MIN_ATTACHMENTS_FREE_HEADROOM,
  type AttachmentOffloadRecord,
} from "./attachmentsOffload.ts";
import * as StemcellsDrives from "./StemcellsDrives.ts";

// Offloads finalized chat attachments to a connected external drive (copy to `.tmp`, verify byte
// count, atomic rename, only then remove local copy) and brings them back the same way. New
// uploads always write locally so unplugging never interrupts chats; offloaded files resolve
// transparently through `attachmentStore.ts` whenever the drive is connected.

export class AttachmentOffloadError extends Schema.TaggedError<AttachmentOffloadError>()(
  "AttachmentOffloadError",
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

const isAttachmentOffloadError = Schema.is(AttachmentOffloadError);

const fail = (reason: string, cause?: unknown) =>
  Effect.fail(new AttachmentOffloadError({ reason, ...(cause === undefined ? {} : { cause }) }));

export interface EligibleAttachmentDrive {
  readonly id: string;
  readonly name: string;
  readonly free: number;
  readonly total: number;
  readonly detail: string | null;
  readonly slowLink: boolean;
}

export type AttachmentOffloadPhase = "measuring" | "copying" | "finishing";

export interface AttachmentOffloadJob {
  readonly direction: "offload" | "back";
  readonly driveName: string;
  readonly phase: AttachmentOffloadPhase;
  readonly doneBytes: number;
  readonly totalBytes: number;
  readonly doneFiles: number;
  readonly totalFiles: number;
}

export interface AttachmentOffloadOutcome {
  readonly direction: "offload" | "back";
  readonly driveName: string;
  readonly ok: boolean;
  readonly movedFiles: number;
  readonly movedBytes: number;
  readonly reason: string | null;
  readonly at: number;
}

export interface AttachmentsOffloadStatus {
  readonly localBytes: number;
  readonly localCount: number;
  readonly offloadedBytes: number | null;
  readonly offloadedCount: number | null;
  readonly drive?: {
    readonly id: string;
    readonly name: string;
    readonly connected: boolean;
    readonly slowLink: boolean;
    readonly free: number | null;
  };
  readonly eligibleDrives: ReadonlyArray<EligibleAttachmentDrive>;
  readonly job: AttachmentOffloadJob | null;
  readonly last: AttachmentOffloadOutcome | null;
}

export interface AttachmentFileEntry {
  readonly name: string;
  readonly bytes: number;
}

export interface AttachmentOffloadTools {
  readonly listFiles: (dir: string) => Effect.Effect<ReadonlyArray<AttachmentFileEntry>>;
  readonly freeBytes: (dir: string) => Effect.Effect<number, AttachmentOffloadError>;
  readonly copyVerified: (
    source: string,
    target: string,
    expectedBytes: number,
  ) => Effect.Effect<void, AttachmentOffloadError>;
  readonly removeFile: (filePath: string) => Effect.Effect<void, AttachmentOffloadError>;
  readonly fileSize: (filePath: string) => Effect.Effect<number | null>;
}

const nodeTools: AttachmentOffloadTools = {
  listFiles: (dir) =>
    Effect.tryPromise({
      try: async () => {
        const entries = await NodeFSP.readdir(dir, { withFileTypes: true }).catch(() => []);
        const files: Array<AttachmentFileEntry> = [];
        for (let index = 0; index < entries.length; index += 32) {
          const batch = entries.slice(index, index + 32);
          const measured = await Promise.all(
            batch.map(async (entry) => {
              if (!entry.isFile() || !isOffloadableAttachmentFile(entry.name)) return null;
              const stats = await NodeFSP.stat(NodePath.join(dir, entry.name)).catch(() => null);
              if (stats === null || !stats.isFile()) return null;
              return { name: entry.name, bytes: Number(stats.size) };
            }),
          );
          for (const item of measured) {
            if (item !== null) files.push(item);
          }
        }
        return files;
      },
      catch: () => [] as ReadonlyArray<AttachmentFileEntry>,
    }).pipe(Effect.orElseSucceed(() => [] as ReadonlyArray<AttachmentFileEntry>)),
  freeBytes: (dir) =>
    Effect.tryPromise({
      try: () => NodeFSP.statfs(dir).then((stats) => Number(stats.bavail) * Number(stats.bsize)),
      catch: (cause) =>
        new AttachmentOffloadError({ reason: "Couldn't read free space on the drive.", cause }),
    }),
  copyVerified: (source, target, expectedBytes) =>
    Effect.tryPromise({
      try: async () => {
        const temp = `${target}.${NodeCrypto.randomBytes(4).toString("hex")}.tmp`;
        try {
          await NodeFSP.copyFile(source, temp);
          const copied = await NodeFSP.stat(temp);
          if (Number(copied.size) !== expectedBytes) {
            throw new Error(
              `Copied size mismatch (${copied.size} bytes vs expected ${expectedBytes} bytes).`,
            );
          }
          await NodeFSP.rename(temp, target);
        } catch (error) {
          await NodeFSP.rm(temp, { force: true }).catch(() => undefined);
          throw error;
        }
      },
      catch: (cause) =>
        new AttachmentOffloadError({
          reason: "Couldn't copy an attachment cleanly. Everything not yet moved stayed in place.",
          cause,
        }),
    }),
  removeFile: (filePath) =>
    Effect.tryPromise({
      try: () => NodeFSP.rm(filePath, { force: true }),
      catch: (cause) =>
        new AttachmentOffloadError({
          reason: "Couldn't remove the old attachment copy after verifying the new one.",
          cause,
        }),
    }),
  fileSize: (filePath) =>
    Effect.tryPromise({
      try: () =>
        NodeFSP.stat(filePath)
          .then((info) => (info.isFile() ? Number(info.size) : null))
          .catch(() => null),
      catch: () => null,
    }).pipe(Effect.orElseSucceed(() => null)),
};

export class StemcellsAttachmentOffload extends Context.Service<
  StemcellsAttachmentOffload,
  {
    readonly status: () => Effect.Effect<AttachmentsOffloadStatus>;
    /** Starts offloading local finalized attachments to `driveId`; fails at once if it can't start. */
    readonly offload: (driveId: string) => Effect.Effect<void, AttachmentOffloadError>;
    /** Starts bringing offloaded attachments back to the startup drive. */
    readonly bringBack: () => Effect.Effect<void, AttachmentOffloadError>;
  }
>()("t3/stemcells/disk/StemcellsAttachmentOffload") {}

const tally = (files: ReadonlyArray<AttachmentFileEntry>) => ({
  count: files.length,
  bytes: files.reduce((sum, file) => sum + file.bytes, 0),
});

export const makeAttachmentOffload = Effect.fn("StemcellsAttachmentOffload.make")(
  function* (options: {
    readonly attachmentsDir: string;
    readonly file: string;
    readonly platform: NodeJS.Platform;
    readonly drives: StemcellsDrives.StemcellsDrives["Service"];
    readonly tools?: AttachmentOffloadTools;
  }) {
    const { attachmentsDir, file, platform, drives } = options;
    const tools = options.tools ?? nodeTools;
    const fs = yield* FileSystem.FileSystem;
    const running = yield* FiberSet.make<void, never>();
    const lock = yield* Semaphore.make(1);

    let job: AttachmentOffloadJob | null = null;
    let last: AttachmentOffloadOutcome | null = null;
    let record: AttachmentOffloadRecord | null = yield* fs.readFileString(file).pipe(
      Effect.flatMap(decodeAttachmentOffload),
      Effect.orElseSucceed(() => null),
    );

    const saveRecord = Effect.fn("StemcellsAttachmentOffload.saveRecord")(
      function* (next: AttachmentOffloadRecord | null) {
        if (next === null) {
          yield* fs.remove(file, { force: true });
          record = null;
          clearOffloadLookupCache();
          return;
        }
        const temporary = `${file}.tmp`;
        yield* fs.makeDirectory(file.slice(0, file.lastIndexOf("/")), { recursive: true });
        yield* fs.writeFileString(temporary, encodeAttachmentOffload(next));
        yield* fs.rename(temporary, file);
        record = next;
        clearOffloadLookupCache();
      },
      Effect.mapError(
        (cause) =>
          new AttachmentOffloadError({
            reason: "Couldn't save the attachment offload record.",
            cause,
          }),
      ),
    );

    const listEligible = Effect.fn("StemcellsAttachmentOffload.listEligible")(function* () {
      const all = yield* drives.list();
      const candidates = all.filter((drive) => drive.role !== "startup");
      const places: Array<StemcellsDrives.DrivePlace> = [];
      const eligible: Array<EligibleAttachmentDrive> = [];
      for (const drive of candidates) {
        const place = yield* drives.place(drive.id);
        if (place === null) continue;
        places.push(place);
        const fit = canHoldAttachments({ platform, filesystem: place.filesystem });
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

    const syncRecordMount = Effect.fn("StemcellsAttachmentOffload.syncRecordMount")(function* (
      places: ReadonlyArray<StemcellsDrives.DrivePlace>,
    ) {
      if (record === null) return null;
      const connectedPlace = places.find((place) => place.drive.id === record!.driveId) ?? null;
      if (connectedPlace === null) return null;
      const expectedPath = attachmentsDrivePath(connectedPlace.mount, record.relative);
      if (expectedPath !== record.path || connectedPlace.drive.name !== record.driveName) {
        const updated: AttachmentOffloadRecord = {
          ...record,
          driveName: connectedPlace.drive.name,
          path: expectedPath,
        };
        yield* saveRecord(updated).pipe(Effect.ignore);
      }
      return connectedPlace;
    });

    const status = Effect.fn("StemcellsAttachmentOffload.status")(
      function* (): Effect.fn.Return<AttachmentsOffloadStatus> {
        const [{ places, eligible }, localFiles] = yield* Effect.all([
          listEligible(),
          tools.listFiles(attachmentsDir),
        ]);
        const local = tally(localFiles);

        if (record === null) {
          return {
            localBytes: local.bytes,
            localCount: local.count,
            offloadedBytes: null,
            offloadedCount: null,
            eligibleDrives: eligible,
            job,
            last,
          };
        }

        const connectedPlace = yield* syncRecordMount(places);
        if (connectedPlace === null) {
          return {
            localBytes: local.bytes,
            localCount: local.count,
            offloadedBytes: null,
            offloadedCount: null,
            drive: {
              id: record.driveId,
              name: record.driveName,
              connected: false,
              slowLink: false,
              free: null,
            },
            eligibleDrives: eligible,
            job,
            last,
          };
        }

        const offloadedFiles = yield* tools.listFiles(record.path);
        const offloaded = tally(offloadedFiles);
        return {
          localBytes: local.bytes,
          localCount: local.count,
          offloadedBytes: offloaded.bytes,
          offloadedCount: offloaded.count,
          drive: {
            id: connectedPlace.drive.id,
            name: connectedPlace.drive.name,
            connected: true,
            slowLink: connectedPlace.slowLink === true,
            free: connectedPlace.drive.free,
          },
          eligibleDrives: eligible,
          job,
          last,
        };
      },
    );

    const runTransfer = (
      direction: "offload" | "back",
      driveName: string,
      work: (
        setJob: (next: AttachmentOffloadJob) => void,
      ) => Effect.Effect<
        { readonly movedFiles: number; readonly movedBytes: number },
        AttachmentOffloadError
      >,
    ) =>
      FiberSet.run(
        running,
        Effect.gen(function* () {
          const setJob = (next: AttachmentOffloadJob) => {
            job = next;
          };
          const outcome = yield* Effect.exit(work(setJob));
          const at = yield* Clock.currentTimeMillis;
          job = null;
          if (outcome._tag === "Success") {
            last = {
              direction,
              driveName,
              ok: true,
              movedFiles: outcome.value.movedFiles,
              movedBytes: outcome.value.movedBytes,
              reason: null,
              at,
            };
            return;
          }
          const error = Cause.squash(outcome.cause);
          last = {
            direction,
            driveName,
            ok: false,
            movedFiles: 0,
            movedBytes: 0,
            reason: isAttachmentOffloadError(error)
              ? error.reason
              : "The attachment transfer didn't finish.",
            at,
          };
        }).pipe(
          Effect.ensuring(
            Effect.sync(() => {
              job = null;
            }),
          ),
        ),
      );

    const offload = Effect.fn("StemcellsAttachmentOffload.offload")(function* (driveId: string) {
      yield* lock.withPermit(
        Effect.gen(function* () {
          if (job !== null) {
            return yield* fail("An attachment transfer is already running.");
          }
          const place = yield* drives.place(driveId);
          if (place === null) {
            return yield* fail("That drive isn't connected anymore.");
          }
          const fit = canHoldAttachments({ platform, filesystem: place.filesystem });
          if (!fit.ok) return yield* fail(fit.reason);

          if (record !== null && record.driveId !== place.drive.id) {
            return yield* fail(
              `Attachments are already offloaded on ${record.driveName}. Bring them back before offloading to another drive.`,
            );
          }

          const localFiles = yield* tools.listFiles(attachmentsDir);
          if (localFiles.length === 0) {
            return yield* fail("There are no finalized attachments on this Mac to offload.");
          }
          const { bytes: totalBytes, count: totalFiles } = tally(localFiles);

          const machine = (yield* drives.machine()) ?? "default";
          const relative = record?.relative ?? attachmentsDriveRelative(machine);
          const targetDir = attachmentsDrivePath(place.mount, relative);

          yield* fs.makeDirectory(targetDir, { recursive: true }).pipe(
            Effect.mapError(
              (cause) =>
                new AttachmentOffloadError({
                  reason: `Couldn't create the attachments folder on ${place.drive.name}. Check its permissions.`,
                  cause,
                }),
            ),
          );
          yield* fs.access(targetDir, { writable: true }).pipe(
            Effect.mapError(
              (cause) =>
                new AttachmentOffloadError({
                  reason: `Can't write to ${place.drive.name}. Check its permissions.`,
                  cause,
                }),
            ),
          );

          const free = yield* tools.freeBytes(targetDir);
          if (free < totalBytes + MIN_ATTACHMENTS_FREE_HEADROOM) {
            return yield* fail(
              `${place.drive.name} doesn't have enough free space for these attachments.`,
            );
          }

          // Persist record BEFORE unlinking any local file so reads find moved files immediately.
          const nextRecord: AttachmentOffloadRecord = {
            version: 1,
            driveId: place.drive.id,
            driveName: place.drive.name,
            relative,
            path: targetDir,
            offloadedAt: yield* Clock.currentTimeMillis,
          };
          yield* saveRecord(nextRecord);

          job = {
            direction: "offload",
            driveName: place.drive.name,
            phase: "copying",
            doneBytes: 0,
            totalBytes,
            doneFiles: 0,
            totalFiles,
          };

          yield* runTransfer("offload", place.drive.name, (setJob) =>
            Effect.gen(function* () {
              let doneBytes = 0;
              let doneFiles = 0;
              for (const fileEntry of localFiles) {
                const source = NodePath.join(attachmentsDir, fileEntry.name);
                const target = NodePath.join(targetDir, fileEntry.name);
                const existingTargetBytes = yield* tools.fileSize(target);
                if (existingTargetBytes !== fileEntry.bytes) {
                  yield* tools.copyVerified(source, target, fileEntry.bytes);
                }
                yield* tools.removeFile(source);
                doneBytes += fileEntry.bytes;
                doneFiles += 1;
                setJob({
                  direction: "offload",
                  driveName: place.drive.name,
                  phase: "copying",
                  doneBytes,
                  totalBytes,
                  doneFiles,
                  totalFiles,
                });
              }
              setJob({
                direction: "offload",
                driveName: place.drive.name,
                phase: "finishing",
                doneBytes,
                totalBytes,
                doneFiles,
                totalFiles,
              });
              return { movedFiles: doneFiles, movedBytes: doneBytes };
            }),
          );
        }),
      );
    });

    const bringBack = Effect.fn("StemcellsAttachmentOffload.bringBack")(function* () {
      yield* lock.withPermit(
        Effect.gen(function* () {
          if (job !== null) {
            return yield* fail("An attachment transfer is already running.");
          }
          if (record === null) {
            return yield* fail("No attachments are offloaded to an external drive.");
          }
          const { places } = yield* listEligible();
          const connectedPlace = yield* syncRecordMount(places);
          if (connectedPlace === null) {
            return yield* fail(
              `${record.driveName} isn't connected. Plug it in to bring attachments back.`,
            );
          }

          const sourceDir = record.path;
          const driveName = connectedPlace.drive.name;
          const offloadedFiles = yield* tools.listFiles(sourceDir);
          const { bytes: totalBytes, count: totalFiles } = tally(offloadedFiles);

          yield* fs.makeDirectory(attachmentsDir, { recursive: true }).pipe(
            Effect.mapError(
              (cause) =>
                new AttachmentOffloadError({
                  reason: "Couldn't prepare the local attachments folder.",
                  cause,
                }),
            ),
          );

          if (totalFiles === 0) {
            yield* saveRecord(null);
            yield* fs.remove(sourceDir, { recursive: false }).pipe(Effect.ignore);
            last = {
              direction: "back",
              driveName,
              ok: true,
              movedFiles: 0,
              movedBytes: 0,
              reason: null,
              at: yield* Clock.currentTimeMillis,
            };
            return;
          }

          const free = yield* tools.freeBytes(attachmentsDir);
          if (free < totalBytes + MIN_ATTACHMENTS_FREE_HEADROOM) {
            return yield* fail(
              "This Mac doesn't have enough free space to bring all offloaded attachments back.",
            );
          }

          job = {
            direction: "back",
            driveName,
            phase: "copying",
            doneBytes: 0,
            totalBytes,
            doneFiles: 0,
            totalFiles,
          };

          yield* runTransfer("back", driveName, (setJob) =>
            Effect.gen(function* () {
              let doneBytes = 0;
              let doneFiles = 0;
              for (const fileEntry of offloadedFiles) {
                const source = NodePath.join(sourceDir, fileEntry.name);
                const target = NodePath.join(attachmentsDir, fileEntry.name);
                const existingLocalBytes = yield* tools.fileSize(target);
                if (existingLocalBytes !== fileEntry.bytes) {
                  yield* tools.copyVerified(source, target, fileEntry.bytes);
                }
                yield* tools.removeFile(source);
                doneBytes += fileEntry.bytes;
                doneFiles += 1;
                setJob({
                  direction: "back",
                  driveName,
                  phase: "copying",
                  doneBytes,
                  totalBytes,
                  doneFiles,
                  totalFiles,
                });
              }
              setJob({
                direction: "back",
                driveName,
                phase: "finishing",
                doneBytes,
                totalBytes,
                doneFiles,
                totalFiles,
              });
              const remaining = yield* tools.listFiles(sourceDir);
              if (remaining.length === 0) {
                yield* saveRecord(null);
                yield* fs.remove(sourceDir, { recursive: false }).pipe(Effect.ignore);
              }
              return { movedFiles: doneFiles, movedBytes: doneBytes };
            }),
          );
        }),
      );
    });

    return {
      service: StemcellsAttachmentOffload.of({ status, offload, bringBack }),
      settled: FiberSet.awaitEmpty(running),
    };
  },
);

export const layer = Layer.effect(
  StemcellsAttachmentOffload,
  Effect.gen(function* () {
    const stateDir = yield* UpstreamDiskWarn.diskStateDir;
    const attachmentsDir = yield* UpstreamAttachments.attachmentsDirectory;
    const platform = yield* UpstreamDisk.HostPlatform;
    const drives = yield* StemcellsDrives.StemcellsDrives;
    return (yield* makeAttachmentOffload({
      attachmentsDir,
      file: attachmentsOffloadFile(stateDir),
      platform,
      drives,
    })).service;
  }),
);
