import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FiberHandle from "effect/FiberHandle";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import * as UpstreamDisk from "../upstream/disk.ts";
import * as UpstreamDiskWarn from "../upstream/diskWarn.ts";
import {
  makeNativeDuLeaf,
  readLocalSnapshots,
  readSimulatorRuntimes,
  type LocalSnapshots,
  type SimulatorRuntime,
} from "./insights.ts";
import { diskReport } from "./report.ts";
import { DISK_KINDS, FINDING_KINDS } from "./rules.ts";
import {
  diskMap,
  machineFolders,
  readVolume,
  rebased,
  walkDisk,
  type DiskMap,
  type DiskVolume,
} from "./walk.ts";

export class DiskVolumeError extends Schema.TaggedError<DiskVolumeError>()("DiskVolumeError", {
  cause: Schema.Defect(),
}) {
  override get message(): string {
    return "Could not read the size of the disk.";
  }
}

class DiskWalkError extends Schema.TaggedError<DiskWalkError>()("DiskWalkError", {
  cause: Schema.Defect(),
}) {
  override get message(): string {
    return "The disk walk failed.";
  }
}

export interface DiskLook {
  readonly volume: DiskVolume;
  readonly scanning: boolean;
  /** Bytes the walk under way has counted. */
  readonly counted: number;
  /** The last completed measurement, or a live progressive snapshot while the first walk runs. */
  readonly map: DiskMap | null;
  /** True while `map` is a live in-progress snapshot of the walk currently running. */
  readonly live?: boolean;
}

export type DiskReportLook =
  | { readonly measured: true; readonly report: string }
  | { readonly measured: false; readonly counted: number };

export class StemcellsDisk extends Context.Service<
  StemcellsDisk,
  {
    /**
     * The disk now and the last measurement (loaded from disk cache on cold start).
     * Starts a walk, off the request, when there is none yet, the last is old, or `again` asks for one.
     */
    readonly look: (input: { readonly again: boolean }) => Effect.Effect<DiskLook, DiskVolumeError>;
    /** The disk now, one `statfs`: never starts a walk, never keeps one alive. */
    readonly volume: () => Effect.Effect<DiskVolume, DiskVolumeError>;
    /**
     * The measurement as the cleanup Cell reads it: the last one when it is
     * fresh, else one walked now, waited for up to `REPORT_WAIT_MS`.
     */
    readonly report: () => Effect.Effect<DiskReportLook, DiskVolumeError>;
  }
>()("t3/stemcells/disk/StemcellsDisk") {}

/** Older than this, looking measures again. */
const FRESHNESS_MS = 30 * 60_000;
/** A persisted cache older than this is ignored on cold start. */
const CACHE_MAX_AGE_MS = 24 * 60 * 60_000;
/** A walk nobody looks at for this long stops: the page closed, or the Cell stopped asking. */
const UNWATCHED_MS = 30_000;
/**
 * How long a report call waits on a walk: under the shortest MCP tool
 * timeout a provider sets (Codex's 60 s), so a long walk answers "still
 * measuring" and the Cell calls again.
 */
const REPORT_WAIT_MS = 45_000;

const diskMapFile = (stateDir: string) => `${stateDir}/stemcells/disk-map.json`;

const StoredDiskItem = Schema.Struct({
  path: Schema.String,
  bytes: Schema.Number,
  label: Schema.optionalKey(Schema.String),
  status: Schema.optionalKey(Schema.Literals(["active", "settled", "orphan"])),
  detail: Schema.optionalKey(Schema.String),
  command: Schema.optionalKey(Schema.String),
});

const StoredDiskMap = Schema.Struct({
  version: Schema.Literal(1),
  home: Schema.String,
  map: Schema.Struct({
    measuredAt: Schema.Number,
    total: Schema.Number,
    free: Schema.Number,
    partial: Schema.Boolean,
    buckets: Schema.Array(
      Schema.Struct({
        kind: Schema.Literals(DISK_KINDS),
        bytes: Schema.Number,
        items: Schema.Array(StoredDiskItem),
      }),
    ),
    findings: Schema.Array(
      Schema.Struct({
        kind: Schema.Literals(FINDING_KINDS),
        bytes: Schema.Number,
        count: Schema.Number,
        paths: Schema.Array(StoredDiskItem),
      }),
    ),
    unreadable: Schema.Array(Schema.String),
    snapshots: Schema.optionalKey(
      Schema.Struct({
        count: Schema.Number,
        names: Schema.Array(Schema.String),
      }),
    ),
  }),
});

const decodeStoredMap = Schema.decodeUnknownEffect(Schema.fromJsonString(StoredDiskMap));

const encodeStoredMap = (home: string, map: DiskMap) => JSON.stringify({ version: 1, home, map });

const make = Effect.gen(function* () {
  const readKnownFolders = yield* UpstreamDisk.knownFoldersReader;
  const readWorktreeStates = yield* UpstreamDisk.worktreeStatesReader;
  const platform = yield* UpstreamDisk.HostPlatform;
  const home = yield* UpstreamDisk.HostHome;
  const fs = yield* Effect.serviceOption(FileSystem.FileSystem);
  const stateDir = yield* Effect.serviceOption(UpstreamDiskWarn.diskStateDir).pipe(
    Effect.flatMap((opt) =>
      Option.isSome(opt) ? Effect.option(opt.value) : Effect.succeed(Option.none<string>()),
    ),
  );
  const cachePath =
    Option.isSome(fs) && Option.isSome(stateDir) ? diskMapFile(stateDir.value) : null;

  const folders = machineFolders(platform, home);
  const machine = platform === "darwin" ? "this Mac" : "this computer";
  const duLeaf = makeNativeDuLeaf(platform);
  const walks = yield* FiberHandle.make<void, never>();

  let map: DiskMap | null = null;
  let liveMap: DiskMap | null = null;
  let cacheLoaded = false;
  let attemptedAt = 0;
  let lookedAt = 0;
  let scanning = false;
  let counted = 0;
  // Cells waiting on a walk keep it watched, as an open Settings › Disk does.
  let waiting = 0;

  const volumeNow = Effect.tryPromise({
    try: () => readVolume(folders.home),
    catch: (cause) => new DiskVolumeError({ cause }),
  });

  const loadCacheOnce = Effect.gen(function* () {
    if (cacheLoaded) return;
    cacheLoaded = true;
    if (cachePath === null || Option.isNone(fs)) return;
    const now = yield* Clock.currentTimeMillis;
    const restored = yield* fs.value.readFileString(cachePath).pipe(
      Effect.flatMap((text) => decodeStoredMap(text)),
      Effect.option,
    );
    if (Option.isNone(restored)) return;
    const { home: savedHome, map: savedMap } = restored.value;
    if (savedHome !== home || now - savedMap.measuredAt > CACHE_MAX_AGE_MS) return;
    map = savedMap as DiskMap;
    attemptedAt = savedMap.measuredAt;
  });

  const persistMap = (next: DiskMap) => {
    if (cachePath === null || Option.isNone(fs)) return Effect.void;
    const fileSystem = fs.value;
    const tmp = `${cachePath}.tmp`;
    return Effect.gen(function* () {
      yield* fileSystem.makeDirectory(cachePath.slice(0, cachePath.lastIndexOf("/")), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(tmp, encodeStoredMap(home, next));
      yield* fileSystem.rename(tmp, cachePath);
    }).pipe(Effect.ignore);
  };

  const measure = Effect.gen(function* () {
    const [known, worktreeStatus, volumeStart] = yield* Effect.all([
      readKnownFolders,
      readWorktreeStates,
      volumeNow,
    ]);
    let snapshots: LocalSnapshots | null = null;
    let runtimes: ReadonlyArray<SimulatorRuntime> = [];

    const walk = yield* Effect.tryPromise({
      try: async (signal) => {
        // Fast host probes (~30–90 ms) start alongside the walk so snapshots and simulator
        // runtimes land in the very first live progressive snapshot.
        const probes = Promise.all([
          readLocalSnapshots(platform, signal).catch(() => null),
          readSimulatorRuntimes(platform, signal).catch(() => []),
        ]).then(([nextSnapshots, nextRuntimes]) => {
          snapshots = nextSnapshots;
          runtimes = nextRuntimes;
        });

        const result = await walkDisk(
          { ...folders, ...known },
          {
            ...(duLeaf === undefined ? {} : { duLeaf }),
            signal,
            // @effect-diagnostics-next-line globalDate:off -- The walk asks between folders, outside the Effect runtime.
            cancelled: () => waiting === 0 && Date.now() - lookedAt > UNWATCHED_MS,
            onProgress: (bytes) => {
              counted = bytes;
            },
            onSnapshot: (partialWalk) => {
              liveMap = diskMap(partialWalk, volumeStart, {
                // @effect-diagnostics-next-line globalDate:off -- Progressive timestamp outside Effect runtime.
                measuredAt: Date.now(),
                snapshots,
                runtimes,
                worktreeStatus,
              });
            },
          },
        );
        await probes;
        return result;
      },
      catch: (cause) => new DiskWalkError({ cause }),
    });
    if (walk === null) {
      // Stopped unwatched: the next look starts over rather than waiting out the freshness.
      attemptedAt = 0;
      liveMap = null;
      return;
    }
    const volume = yield* volumeNow;
    const finished = diskMap(walk, volume, {
      measuredAt: yield* Clock.currentTimeMillis,
      snapshots,
      runtimes,
      worktreeStatus,
    });
    map = finished;
    liveMap = null;
    yield* persistMap(finished);
  }).pipe(
    Effect.catchTags({
      DiskWalkError: (error) => Effect.logWarning("Disk walk failed", error),
      DiskVolumeError: (error) => Effect.logWarning("Disk walk failed", error),
    }),
    Effect.ensuring(
      Effect.sync(() => {
        scanning = false;
        liveMap = null;
      }),
    ),
    Effect.withSpan("StemcellsDisk.measure"),
  );

  const startWalk = Effect.fn("StemcellsDisk.startWalk")(function* (now: number) {
    scanning = true;
    counted = 0;
    liveMap = null;
    attemptedAt = now;
    yield* FiberHandle.run(walks, measure);
  });

  const look = Effect.fn("StemcellsDisk.look")(function* (input: { readonly again: boolean }) {
    yield* loadCacheOnce;
    const now = yield* Clock.currentTimeMillis;
    lookedAt = now;
    const volume = yield* volumeNow;
    const due = input.again || attemptedAt === 0 || now - attemptedAt > FRESHNESS_MS;
    if (!scanning && due) yield* startWalk(now);
    const activeMap = map ?? liveMap;
    return {
      volume,
      scanning,
      counted,
      map: activeMap === null ? null : rebased(activeMap, volume),
      ...(map === null && liveMap !== null ? { live: true } : {}),
    } satisfies DiskLook;
  });

  const fresh = (now: number) => map !== null && now - map.measuredAt <= FRESHNESS_MS;

  const report = Effect.fn("StemcellsDisk.report")(function* () {
    yield* loadCacheOnce;
    if (!fresh(yield* Clock.currentTimeMillis)) {
      if (!scanning) yield* startWalk(yield* Clock.currentTimeMillis);
      waiting += 1;
      yield* FiberHandle.awaitEmpty(walks).pipe(
        Effect.timeoutOption(REPORT_WAIT_MS),
        // A Cell told "still measuring" calls again: the walk gets the same
        // grace an open Settings › Disk would give it, not cancelled at once.
        Effect.ensuring(
          Effect.map(Clock.currentTimeMillis, (now) => {
            waiting -= 1;
            lookedAt = now;
          }),
        ),
      );
    }
    // A walk that failed leaves the last measurement, stale or none.
    if (map === null || scanning) return { measured: false, counted } satisfies DiskReportLook;
    return {
      measured: true,
      report: diskReport(rebased(map, yield* volumeNow), machine, undefined, platform),
    } satisfies DiskReportLook;
  });

  const volume = Effect.fn("StemcellsDisk.volume")(function* () {
    return yield* volumeNow;
  });

  return StemcellsDisk.of({ look, volume, report });
});

export const layer = Layer.effect(StemcellsDisk, make);
