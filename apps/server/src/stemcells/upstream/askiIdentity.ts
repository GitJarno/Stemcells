/**
 * Persists Aski's thread identity (`~/.stemcells/userdata/stemcells/aski/state.json`), adopts an
 * existing Aski thread on startup (including one whose model was switched away from the legacy
 * `"aski"` provider instance), and removes the legacy duplicate `"aski"` provider instance from
 * `settings.json` once no active thread depends on it.
 */
import {
  CommandId,
  defaultInstanceIdForDriver,
  type OrchestrationV2ThreadShell,
  ProviderDriverKind,
  ProviderInstanceId,
  ThreadId,
} from "@t3tools/contracts";
import { modelSelectionCommandType } from "@t3tools/shared/model";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";

import * as ThreadManagement from "../../orchestration-v2/ThreadManagementService.ts";
import * as ManagedProjectFolders from "../../project/ManagedProjectFolders.ts";
import * as ServerRuntimeStartup from "../../serverRuntimeStartup.ts";
import * as ServerSettings from "../../serverSettings.ts";
import {
  adoptAskiState,
  currentAskiState,
  EMPTY_ASKI_STATE,
  setAskiState,
  withFreshAskiThread,
  type AdoptionShell,
  type AskiState,
} from "../aski/identity.ts";
import { ASKI_INSTANCE_ID } from "../aski/instanceId.ts";
import * as UpstreamPlanner from "./planner.ts";

const StateSchema = Schema.Struct({
  v: Schema.Literal(1),
  threadId: Schema.NullOr(Schema.String),
  past: Schema.Array(Schema.String),
});
const decodeState = Schema.decodeUnknownEffect(Schema.fromJsonString(StateSchema));
const encodeState = Schema.encodeEffect(Schema.fromJsonString(StateSchema));

export class AskiIdentity extends Context.Service<
  AskiIdentity,
  {
    readonly recordFresh: (threadId: string) => Effect.Effect<void>;
    readonly recordCurrent: (threadId: string) => Effect.Effect<void>;
  }
>()("t3/stemcells/upstream/askiIdentity") {}

const adoptionShellOf = (shell: OrchestrationV2ThreadShell): AdoptionShell => ({
  id: shell.id,
  projectId: shell.projectId,
  providerInstanceId: shell.providerInstanceId,
  parentThreadId: shell.lineage.parentThreadId,
  deleted: shell.deletedAt !== null,
  archived: shell.archivedAt !== null,
  settled: shell.settledAt !== null,
  pinned: shell.pinnedAt !== null,
  createdAtMs: DateTime.toEpochMillis(shell.createdAt),
});

export const layer = Layer.effect(
  AskiIdentity,
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const folder = yield* UpstreamPlanner.askiFolder;
    const file = path.join(folder, "state.json");
    const startup = yield* ServerRuntimeStartup.ServerRuntimeStartup;
    const threads = yield* ThreadManagement.ThreadManagementService;
    const folders = yield* ManagedProjectFolders.ManagedProjectFolders;
    const settings = yield* ServerSettings.ServerSettingsService;
    const lock = yield* Semaphore.make(1);

    const loadFile: Effect.Effect<AskiState> = fs.readFileString(file).pipe(
      Effect.flatMap(decodeState),
      Effect.orElseSucceed(() => EMPTY_ASKI_STATE),
    );

    const saveFile = Effect.fn("AskiIdentity.save")(
      function* (next: AskiState) {
        const text = yield* encodeState(next);
        yield* fs.makeDirectory(folder, { recursive: true });
        const temporary = `${file}.tmp`;
        yield* fs.writeFileString(temporary, `${text}\n`);
        yield* fs.rename(temporary, file);
      },
      Effect.catchCause((cause) => Effect.logWarning("Couldn't save Aski's state", cause)),
    );

    // Load persisted state immediately so synchronous readers know Aski before command readiness.
    const initial = yield* loadFile;
    setAskiState(initial);

    const recordFresh = (threadId: string) =>
      lock.withPermit(
        Effect.gen(function* () {
          const next = withFreshAskiThread(currentAskiState(), threadId);
          setAskiState(next);
          yield* saveFile(next);
        }),
      );

    const recordCurrent = (threadId: string) =>
      lock.withPermit(
        Effect.gen(function* () {
          const current = currentAskiState();
          if (current.threadId === threadId) return;
          const next = withFreshAskiThread(current, threadId);
          setAskiState(next);
          yield* saveFile(next);
        }),
      );

    // Hydrate against live shells and clean up the legacy duplicate `"aski"` provider instance.
    const hydrate = Effect.gen(function* () {
      yield* startup.awaitCommandReady.pipe(Effect.orDie);
      const { threads: shells } = yield* threads.getShellSnapshot();
      const projectIds = [...new Set(shells.map((shell) => shell.projectId))];
      let scratchProjectId: string | null = null;
      for (const projectId of projectIds) {
        if (yield* folders.isScratchProject(projectId)) {
          scratchProjectId = projectId;
          break;
        }
      }

      const adopted = yield* lock.withPermit(
        Effect.gen(function* () {
          const current = currentAskiState();
          const result = adoptAskiState(shells.map(adoptionShellOf), current, scratchProjectId);
          if (result.changed) {
            setAskiState(result.state);
            yield* saveFile(result.state);
          }
          return result.state;
        }),
      );

      const askiInstanceId = ProviderInstanceId.make(ASKI_INSTANCE_ID);
      const currentSettings = yield* settings.getSettings.pipe(Effect.option);
      if (Option.isNone(currentSettings)) return;
      const legacyInstance = currentSettings.value.providerInstances[askiInstanceId];
      if (legacyInstance === undefined) return;

      // Move the active Aski thread off the legacy `"aski"` instance onto its driver's real
      // instance before deleting the duplicate instance from settings.json.
      if (adopted.threadId !== null) {
        const active = shells.find((shell) => shell.id === adopted.threadId);
        if (active !== undefined && active.providerInstanceId === ASKI_INSTANCE_ID) {
          const targetInstanceId = defaultInstanceIdForDriver(
            legacyInstance.driver ?? ProviderDriverKind.make("claudeAgent"),
          );
          const nextSelection = { ...active.modelSelection, instanceId: targetInstanceId };
          const commandType = modelSelectionCommandType(active.providerInstanceId, nextSelection);
          yield* threads
            .dispatch({
              type: commandType,
              commandId: CommandId.make(`stemcells-aski-migrate:${active.id}:${targetInstanceId}`),
              threadId: ThreadId.make(active.id),
              modelSelection: nextSelection,
            })
            .pipe(Effect.ignore);
        }
      }

      yield* settings
        .updateProviderInstance({ operation: "remove", instanceId: askiInstanceId })
        .pipe(
          Effect.catchCause((cause) =>
            Effect.logWarning("Couldn't remove legacy Aski provider instance", cause),
          ),
        );
    }).pipe(
      Effect.catchCause((cause) => Effect.logWarning("Couldn't hydrate Aski's identity", cause)),
    );

    yield* Effect.forkScoped(hydrate);

    return AskiIdentity.of({ recordFresh, recordCurrent });
  }),
);
