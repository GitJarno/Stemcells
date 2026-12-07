/**
 * Aski's chat lifecycle on the server: `ensure` returns the active Aski chat (creating and pinning
 * one on a normal provider if none exists yet), and `fresh` starts a fresh Aski chat on the same
 * model while settling the one before. No command id here starts `server:`, so the old chat's
 * settle reads as the person's (`settledByHandAt`) and every Mac closes its panes.
 */
import {
  CommandId,
  defaultInstanceIdForDriver,
  type ModelSelection,
  type OrchestrationV2ServerCommand,
  type OrchestrationV2ThreadShell,
  type ProjectId,
  ProviderDriverKind,
  ProviderInstanceId,
  type RuntimeMode,
  ThreadId,
} from "@t3tools/contracts";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";
import * as SecureRandom from "effect/crypto/SecureRandom";

import * as ThreadManagement from "../../orchestration-v2/ThreadManagementService.ts";
import * as ManagedProjectFolders from "../../project/ManagedProjectFolders.ts";
import * as ProviderRegistry from "../../provider/ProviderRegistry.ts";
import * as ServerSettings from "../../serverSettings.ts";
import { askiThreadOf } from "../aski/askiThread.ts";
import { currentAskiState, setAskiState, withFreshAskiThread } from "../aski/identity.ts";
import { ASKI_INSTANCE_ID } from "../aski/instanceId.ts";
import * as AskiIdentity from "./askiIdentity.ts";

/** Aski's chat's title. */
const ASKI_TITLE = "Aski";
/** Preferred driver order when no server default model is set. */
const PREFERRED_DRIVERS = ["claudeAgent", "codex", "antigravity", "opencode"] as const;

export class AskiFreshError extends Schema.TaggedError<AskiFreshError>()("AskiFreshError", {
  /** `no-aski`: there is no Aski chat yet; `no-provider`: no usable provider; `refused`: upstream said no. */
  reason: Schema.Literals(["no-aski", "no-provider", "refused"]),
  message: Schema.String,
}) {}

export class AskiFresh extends Context.Service<
  AskiFresh,
  {
    /** Starts a fresh Aski chat and settles the one before; the fresh one's thread. */
    readonly fresh: Effect.Effect<{ readonly threadId: ThreadId }, AskiFreshError>;
    /** Returns the active Aski chat, or creates and pins one on a real provider if none exists. */
    readonly ensure: Effect.Effect<{ readonly threadId: ThreadId }, AskiFreshError>;
  }
>()("t3/stemcells/upstream/askiFresh") {}

/** The commands that make `threadId` Aski's chat in `projectId` and put `old` away. */
function freshCommands(
  old: OrchestrationV2ThreadShell,
  threadId: ThreadId,
  projectId: ProjectId,
  modelSelection: ModelSelection,
): ReadonlyArray<OrchestrationV2ServerCommand> {
  const id = (step: string) => CommandId.make(`stemcells-aski-fresh:${threadId}:${step}`);
  return [
    {
      type: "thread.create",
      commandId: id("create"),
      createdBy: "user",
      creationSource: "server",
      threadId,
      projectId,
      title: ASKI_TITLE,
      modelSelection,
      runtimeMode: old.runtimeMode,
      interactionMode: "default",
      branch: null,
      worktreePath: null,
    },
    { type: "thread.pin", commandId: id("pin"), threadId },
    { type: "thread.unpin", commandId: id("unpin"), threadId: old.id },
    { type: "thread.settle", commandId: id("settle"), threadId: old.id },
  ];
}

function createCommands(
  threadId: ThreadId,
  projectId: ProjectId,
  modelSelection: ModelSelection,
  runtimeMode: RuntimeMode,
): ReadonlyArray<OrchestrationV2ServerCommand> {
  const id = (step: string) => CommandId.make(`stemcells-aski-ensure:${threadId}:${step}`);
  return [
    {
      type: "thread.create",
      commandId: id("create"),
      createdBy: "user",
      creationSource: "server",
      threadId,
      projectId,
      title: ASKI_TITLE,
      modelSelection,
      runtimeMode,
      interactionMode: "default",
      branch: null,
      worktreePath: null,
    },
    { type: "thread.pin", commandId: id("pin"), threadId },
  ];
}

export const layer = Layer.effect(
  AskiFresh,
  Effect.gen(function* () {
    const threads = yield* ThreadManagement.ThreadManagementService;
    const folders = yield* ManagedProjectFolders.ManagedProjectFolders;
    const random = yield* SecureRandom.SecureRandom;
    const identityOpt = yield* Effect.serviceOption(AskiIdentity.AskiIdentity);
    const settingsOpt = yield* Effect.serviceOption(ServerSettings.ServerSettingsService);
    const providersOpt = yield* Effect.serviceOption(ProviderRegistry.ProviderRegistry);
    // One at a time: two at once could each pin a chat and leave two Askis pinned.
    const one = yield* Semaphore.make(1);

    const refused = (error: { readonly message: string }) =>
      new AskiFreshError({ reason: "refused", message: error.message });

    const recordFresh = (threadId: ThreadId) =>
      Option.isSome(identityOpt)
        ? identityOpt.value.recordFresh(threadId)
        : Effect.sync(() => setAskiState(withFreshAskiThread(currentAskiState(), threadId)));

    const recordCurrent = (threadId: ThreadId) =>
      Option.isSome(identityOpt)
        ? identityOpt.value.recordCurrent(threadId)
        : Effect.sync(() => {
            if (currentAskiState().threadId !== threadId) {
              setAskiState(withFreshAskiThread(currentAskiState(), threadId));
            }
          });

    /** Resolves an old `"aski"` instance selection to its driver's normal instance when possible. */
    const normalizeSelection = Effect.fn("AskiFresh.normalizeSelection")(function* (
      selection: ModelSelection,
    ) {
      if (selection.instanceId !== ASKI_INSTANCE_ID) return selection;
      if (Option.isNone(settingsOpt)) return selection;
      const current = yield* settingsOpt.value.getSettings.pipe(Effect.option);
      const legacy = Option.isSome(current)
        ? current.value.providerInstances[ProviderInstanceId.make(ASKI_INSTANCE_ID)]
        : undefined;
      if (legacy === undefined) return selection;
      return {
        ...selection,
        instanceId: defaultInstanceIdForDriver(
          legacy.driver ?? ProviderDriverKind.make("claudeAgent"),
        ),
      };
    });

    const pickModelForNewAski = Effect.gen(function* () {
      const currentSettings = Option.isSome(settingsOpt)
        ? yield* settingsOpt.value.getSettings.pipe(Effect.option)
        : Option.none();
      const providers = Option.isSome(providersOpt)
        ? yield* providersOpt.value.getProviders.pipe(Effect.orElseSucceed(() => []))
        : [];
      const runtimeMode: RuntimeMode = Option.isSome(currentSettings)
        ? currentSettings.value.defaultRuntimeMode
        : "full-access";

      const usable = providers.filter(
        (provider) =>
          provider.instanceId !== ASKI_INSTANCE_ID &&
          provider.installed &&
          provider.enabled &&
          provider.models.length > 0,
      );

      const configuredDefault = Option.isSome(currentSettings)
        ? currentSettings.value.defaultModelSelection
        : null;
      if (
        configuredDefault !== null &&
        configuredDefault.instanceId !== ASKI_INSTANCE_ID &&
        (usable.length === 0 ||
          usable.some((provider) => provider.instanceId === configuredDefault.instanceId))
      ) {
        return { modelSelection: configuredDefault, runtimeMode };
      }

      const preferred =
        PREFERRED_DRIVERS.map((driver) =>
          usable.find((provider) => provider.instanceId === driver || provider.driver === driver),
        ).find((provider) => provider !== undefined) ?? usable[0];

      if (preferred === undefined) {
        return yield* new AskiFreshError({
          reason: "no-provider",
          message: "No enabled provider is available to start Aski.",
        });
      }
      const model =
        preferred.models.find((candidate) => candidate.isDefault)?.slug ??
        preferred.models[0]!.slug;
      return {
        modelSelection: { instanceId: preferred.instanceId, model },
        runtimeMode,
      };
    });

    const fresh = Effect.gen(function* () {
      const { threads: shells } = yield* threads.getShellSnapshot().pipe(Effect.mapError(refused));
      const oldId = askiThreadOf(shells);
      const old = shells.find((shell) => shell.id === oldId);
      if (old === undefined) {
        return yield* new AskiFreshError({
          reason: "no-aski",
          message: "Aski has no chat on this server to start afresh from.",
        });
      }
      const projectId = yield* folders.ensureScratchProject.pipe(
        Effect.map((scratch) => scratch.projectId),
        Effect.orElseSucceed(() => old.projectId),
      );
      const threadId = ThreadId.make(yield* random.uuidV4());
      const modelSelection = yield* normalizeSelection(old.modelSelection);
      for (const command of freshCommands(old, threadId, projectId, modelSelection)) {
        yield* threads.dispatch(command).pipe(Effect.mapError(refused));
      }
      yield* recordFresh(threadId);
      return { threadId };
    }).pipe(one.withPermit, Effect.withSpan("AskiFresh.fresh"));

    const ensure = Effect.gen(function* () {
      const { threads: shells } = yield* threads.getShellSnapshot().pipe(Effect.mapError(refused));
      const existingId = askiThreadOf(shells);
      const existing = shells.find((shell) => shell.id === existingId);
      if (
        existing !== undefined &&
        existing.archivedAt === null &&
        (existing.settledAt === null || existing.pinnedAt !== null)
      ) {
        if (existing.pinnedAt === null) {
          yield* threads
            .dispatch({
              type: "thread.pin",
              commandId: CommandId.make(`stemcells-aski-pin:${existing.id}`),
              threadId: existing.id,
            })
            .pipe(Effect.ignore);
        }
        yield* recordCurrent(existing.id);
        return { threadId: existing.id };
      }
      const projectId = yield* folders.ensureScratchProject.pipe(
        Effect.map((scratch) => scratch.projectId),
        Effect.mapError(refused),
      );
      const { modelSelection, runtimeMode } = yield* pickModelForNewAski;
      const threadId = ThreadId.make(yield* random.uuidV4());
      for (const command of createCommands(threadId, projectId, modelSelection, runtimeMode)) {
        yield* threads.dispatch(command).pipe(Effect.mapError(refused));
      }
      yield* recordFresh(threadId);
      return { threadId };
    }).pipe(one.withPermit, Effect.withSpan("AskiFresh.ensure"));

    return { fresh, ensure };
  }),
);
