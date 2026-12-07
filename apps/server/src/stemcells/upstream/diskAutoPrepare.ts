import {
  CommandId,
  DEFAULT_PROVIDER_INTERACTION_MODE,
  DEFAULT_SERVER_SETTINGS,
  isProviderAvailable,
  ProjectId,
  ProviderInstanceId,
  ThreadId,
} from "@t3tools/contracts";
import * as HostProcess from "@t3tools/shared/HostProcess";
import { createModelSelection } from "@t3tools/shared/model";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

import {
  DISK_PROJECT,
  DISK_PROJECT_ICON,
  diskProjectFolder,
  pickReadyDiskModel,
} from "../../../../../stemcells/disk/project.ts";
import { CLEANUP_ASK } from "../../../../../stemcells/words/disk.ts";
import * as ServerConfig from "../../config.ts";
import * as ProjectionStore from "../../orchestration-v2/ProjectionStore.ts";
import * as ThreadLaunch from "../../orchestration-v2/ThreadLaunchService.ts";
import * as ManagedProjectFolders from "../../project/ManagedProjectFolders.ts";
import * as ProjectService from "../../project/ProjectService.ts";
import * as ProviderRegistry from "../../provider/ProviderRegistry.ts";
import * as ServerSettings from "../../serverSettings.ts";
import { ASKI_INSTANCE_ID } from "../aski/instanceId.ts";
import { watchAutoPrepare, type AutoPrepareEnv } from "../disk/autoPrepare.ts";
import { readVolume } from "../disk/walk.ts";

// Connects disk auto-prepare (`disk/autoPrepare.ts`) to upstream's project, settings, provider,
// and thread launch services so an opted-in machine quietly prepares a read-only cleanup Cell.

export const layer = Layer.effectDiscard(
  Effect.gen(function* () {
    const configOpt = yield* Effect.serviceOption(ServerConfig.ServerConfig);
    const homeOpt = yield* Effect.serviceOption(HostProcess.HomeDirectory);
    const managedFoldersOpt = yield* Effect.serviceOption(
      ManagedProjectFolders.ManagedProjectFolders,
    );
    const projectsOpt = yield* Effect.serviceOption(ProjectService.ProjectService);
    const projectionsOpt = yield* Effect.serviceOption(ProjectionStore.ProjectionStoreV2);
    const launchesOpt = yield* Effect.serviceOption(ThreadLaunch.ThreadLaunchService);
    const settingsOpt = yield* Effect.serviceOption(ServerSettings.ServerSettingsService);
    const providersOpt = yield* Effect.serviceOption(ProviderRegistry.ProviderRegistry);
    const randomOpt = yield* Effect.serviceOption(SecureRandom.SecureRandom);
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    if (
      Option.isNone(configOpt) ||
      Option.isNone(homeOpt) ||
      Option.isNone(managedFoldersOpt) ||
      Option.isNone(projectsOpt) ||
      Option.isNone(projectionsOpt) ||
      Option.isNone(launchesOpt) ||
      Option.isNone(settingsOpt) ||
      Option.isNone(providersOpt) ||
      Option.isNone(randomOpt)
    ) {
      return;
    }

    const stateDir = configOpt.value.stateDir;
    const home = homeOpt.value;
    const projectsRoot = managedFoldersOpt.value.namedProjectsRoot;
    const projects = projectsOpt.value;
    const projections = projectionsOpt.value;
    const launches = launchesOpt.value;
    const settingsService = settingsOpt.value;
    const providerRegistry = providersOpt.value;
    const random = randomOpt.value;
    const diskFolder = diskProjectFolder(projectsRoot);

    const hasOpenDiskCell = Effect.fn("DiskAutoPrepare.hasOpenDiskCell")(function* () {
      const existing = yield* projects
        .getByWorkspaceRoot(diskFolder)
        .pipe(Effect.orElseSucceed(() => Option.none()));
      if (Option.isNone(existing)) return false;
      const snapshot = yield* projections.getShellSnapshot().pipe(Effect.orElseSucceed(() => null));
      if (snapshot === null) return false;
      return snapshot.threads.some(
        (thread) =>
          thread.projectId === existing.value.id &&
          thread.deletedAt === null &&
          thread.archivedAt === null &&
          thread.settledAt === null,
      );
    });

    const ensureDiskProject = Effect.fn("DiskAutoPrepare.ensureDiskProject")(function* () {
      const existing = yield* projects
        .getByWorkspaceRoot(diskFolder)
        .pipe(Effect.orElseSucceed(() => Option.none()));
      if (Option.isSome(existing)) return existing.value;
      const projectId = ProjectId.make(yield* random.uuidV4());
      const createCommandId = CommandId.make(`stemcells-disk-project:${projectId}`);
      const created = yield* projects
        .create({
          commandId: createCommandId,
          projectId,
          title: DISK_PROJECT.title,
          workspaceRoot: diskFolder,
          createWorkspaceRootIfMissing: true,
        })
        .pipe(Effect.orElseSucceed(() => null));
      if (created === null) return null;
      const iconPath = path.join(diskFolder, DISK_PROJECT.icon);
      const written = yield* fs.makeDirectory(path.dirname(iconPath), { recursive: true }).pipe(
        Effect.andThen(fs.writeFileString(iconPath, DISK_PROJECT_ICON)),
        Effect.as(true),
        Effect.orElseSucceed(() => false),
      );
      if (written) {
        yield* projects
          .update({
            commandId: CommandId.make(`stemcells-disk-icon:${projectId}`),
            projectId,
            faviconPath: DISK_PROJECT.icon,
          })
          .pipe(Effect.orElseSucceed(() => null));
      }
      return created;
    });

    const launchCleanupCell = Effect.fn("DiskAutoPrepare.launchCleanupCell")(function* () {
      const project = yield* ensureDiskProject();
      if (project === null) return false;
      const settings = yield* settingsService.getSettings.pipe(
        Effect.orElseSucceed(() => DEFAULT_SERVER_SETTINGS),
      );
      const resolved = resolveProjectSettings(settings, project.id, project).settings;
      const providers = (yield* providerRegistry.getProviders).map((provider) => ({
        instanceId: provider.instanceId,
        ready:
          provider.enabled &&
          isProviderAvailable(provider) &&
          provider.status === "ready" &&
          provider.auth.status !== "unauthenticated" &&
          provider.instanceId !== ASKI_INSTANCE_ID,
        models: provider.models,
      }));
      const selection = pickReadyDiskModel(
        providers,
        resolved.defaultModelSelection ?? null,
        (instanceId, slug) => createModelSelection(ProviderInstanceId.make(instanceId), slug),
      );
      if (selection === null) return false;
      const threadId = ThreadId.make(yield* random.uuidV4());
      return yield* launches
        .launch({
          commandId: CommandId.make(`stemcells-disk-auto-prepare:${threadId}`),
          threadId,
          projectId: project.id,
          title: "Free space",
          titleRenamed: false,
          modelSelection: selection,
          runtimeMode: resolved.defaultRuntimeMode,
          interactionMode: DEFAULT_PROVIDER_INTERACTION_MODE,
          workspaceStrategy: { type: "root" },
          initialMessage: { text: CLEANUP_ASK, attachments: [] },
          createdBy: "user",
          creationSource: "server",
        })
        .pipe(
          Effect.as(true),
          Effect.catchCause((cause) =>
            Effect.logWarning("DiskAutoPrepare: failed to launch cleanup Cell", cause).pipe(
              Effect.as(false),
            ),
          ),
        );
    });

    const readFreeBytes = Effect.fn("DiskAutoPrepare.readFreeBytes")(function* () {
      return yield* Effect.tryPromise({
        try: () => readVolume(home),
        catch: () => null,
      }).pipe(
        Effect.map((vol) => vol.free),
        Effect.orElseSucceed(() => null),
      );
    });

    const env: AutoPrepareEnv = {
      stateDir,
      readFreeBytes,
      hasOpenDiskCell,
      launchCleanupCell,
    };

    yield* watchAutoPrepare(env);
  }),
);
