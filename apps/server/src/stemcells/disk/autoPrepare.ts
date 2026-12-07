import * as Cause from "effect/Cause";
import * as Clock from "effect/Clock";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Queue from "effect/Queue";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";
import * as Stream from "effect/Stream";

import { decideAutoPrepare, type AutoPrepareState } from "../../../../../stemcells/disk/notice.ts";
import { readWarnBelow, warnFile } from "./warn.ts";

// Opt-in automatic cleanup preparation: default off. When enabled and free space drops under the
// machine's warn threshold (while still above FULL_BELOW), starts one read-only cleanup Cell per
// incident with hysteresis and deduplication.

const PersistedAutoPrepare = Schema.fromJsonString(
  Schema.Struct({
    enabled: Schema.Boolean,
    triggeredAtFree: Schema.NullOr(Schema.Number),
    triggeredAtMs: Schema.NullOr(Schema.Number),
  }),
);
const decodeState = Schema.decodeUnknownEffect(PersistedAutoPrepare);
const encodeState = Schema.encodeEffect(PersistedAutoPrepare);

const DEFAULT_STATE: AutoPrepareState = {
  enabled: false,
  triggeredAtFree: null,
  triggeredAtMs: null,
};

export const autoPrepareFile = (stateDir: string) => `${stateDir}/stemcells/disk-auto-prepare.json`;

const changing = Semaphore.makeUnsafe(1);

/** Listeners woken when auto-prepare is toggled on via HTTP so the check runs promptly. */
const wakes = new Set<() => void>();

export function notifyAutoPrepareChanged(): void {
  for (const wake of wakes) wake();
}

/** Reads the machine's auto-prepare setting and incident state; defaults to disabled. */
export const readAutoPrepare = Effect.fn("DiskAutoPrepare.read")(function* (file: string) {
  const fs = yield* FileSystem.FileSystem;
  const text = yield* fs.readFileString(file).pipe(Effect.orElseSucceed(() => null));
  if (text === null) return DEFAULT_STATE;
  return yield* decodeState(text).pipe(Effect.orElseSucceed(() => DEFAULT_STATE));
});

/** Writes the full auto-prepare state atomically. */
const writeAutoPrepareState = Effect.fn("DiskAutoPrepare.writeState")(function* (
  file: string,
  state: AutoPrepareState,
) {
  const fs = yield* FileSystem.FileSystem;
  yield* fs.makeDirectory(file.slice(0, file.lastIndexOf("/")), { recursive: true });
  const temporary = `${file}.tmp`;
  yield* fs.writeFileString(temporary, yield* encodeState(state));
  yield* fs.rename(temporary, file);
}, changing.withPermit);

/**
 * Toggles automatic cleanup preparation. Enabling clears any previous incident mark so turning
 * it on while already low prepares a cleanup Cell right away.
 */
export const writeAutoPrepareEnabled = Effect.fn("DiskAutoPrepare.writeEnabled")(function* (
  file: string,
  enabled: boolean,
) {
  const current = yield* readAutoPrepare(file);
  const next: AutoPrepareState = enabled
    ? { enabled: true, triggeredAtFree: null, triggeredAtMs: null }
    : { ...current, enabled: false };
  const fs = yield* FileSystem.FileSystem;
  yield* fs.makeDirectory(file.slice(0, file.lastIndexOf("/")), { recursive: true });
  const temporary = `${file}.tmp`;
  yield* fs.writeFileString(temporary, yield* encodeState(next));
  yield* fs.rename(temporary, file);
}, changing.withPermit);

export interface AutoPrepareEnv {
  readonly stateDir: string;
  readonly readFreeBytes: () => Effect.Effect<number | null>;
  readonly hasOpenDiskCell: () => Effect.Effect<boolean>;
  readonly launchCleanupCell: () => Effect.Effect<boolean>;
  readonly now?: () => number;
}

/** Runs one check cycle: resets recovered incidents or starts one read-only cleanup Cell. */
export const evaluateAutoPrepare = Effect.fn("DiskAutoPrepare.evaluate")(function* (
  env: AutoPrepareEnv,
) {
  const file = autoPrepareFile(env.stateDir);
  const state = yield* readAutoPrepare(file);
  if (!state.enabled && state.triggeredAtFree === null) return "noop" as const;
  const free = yield* env.readFreeBytes();
  if (free === null) return "noop" as const;
  const warnBelow = yield* readWarnBelow(warnFile(env.stateDir));
  const hasOpenDiskCell =
    state.enabled && state.triggeredAtFree === null ? yield* env.hasOpenDiskCell() : false;
  const nowMs = env.now ? env.now() : yield* Clock.currentTimeMillis;
  const decision = decideAutoPrepare({
    state,
    free,
    warnBelow,
    hasOpenDiskCell,
    nowMs,
  });
  if (decision.action === "noop") return "noop" as const;
  if (decision.action === "reset") {
    yield* writeAutoPrepareState(file, { ...state, triggeredAtFree: null }).pipe(
      Effect.catchCause((cause) =>
        Effect.logWarning("DiskAutoPrepare: failed to reset recovered incident", cause),
      ),
    );
    return "reset" as const;
  }
  const launched = yield* env.launchCleanupCell();
  if (!launched) return "noop" as const;
  yield* writeAutoPrepareState(file, {
    enabled: true,
    triggeredAtFree: free,
    triggeredAtMs: nowMs,
  }).pipe(
    Effect.catchCause((cause) =>
      Effect.logWarning("DiskAutoPrepare: failed to record triggered incident", cause),
    ),
  );
  return "prepared" as const;
});

const CHECK_EVERY = Duration.minutes(5);
const RESTART_AFTER = Duration.seconds(15);

/** Scoped background loop that evaluates auto-prepare periodically and when toggled on. */
export const watchAutoPrepare = Effect.fn("DiskAutoPrepare.watch")(function* (env: AutoPrepareEnv) {
  const queue = yield* Queue.sliding<void>(1);
  const wake = () => {
    Queue.offerUnsafe(queue, undefined);
  };
  yield* Effect.acquireRelease(
    Effect.sync(() => {
      wakes.add(wake);
    }),
    () =>
      Effect.sync(() => {
        wakes.delete(wake);
      }),
  );

  const ticks = Stream.merge(Stream.tick(CHECK_EVERY), Stream.fromQueue(queue));
  yield* Stream.runForEach(ticks, () => evaluateAutoPrepare(env)).pipe(
    Effect.catchCauseIf(
      (cause) => !Cause.hasInterruptsOnly(cause),
      (cause) => Effect.logWarning("Disk auto-prepare watcher stopped; restarting", cause),
    ),
    Effect.andThen(Effect.sleep(RESTART_AFTER)),
    Effect.forever,
    Effect.forkScoped,
  );
});
