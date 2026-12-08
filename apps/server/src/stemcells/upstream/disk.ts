import {
  AuthAccessWriteScope,
  AuthOrchestrationOperateScope,
  AuthOrchestrationReadScope,
  type AuthEnvironmentScope,
} from "@t3tools/contracts";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import { HttpServerRequest, HttpServerRespondable, type HttpServerResponse } from "effect/http";

import * as EnvironmentAuth from "../../auth/EnvironmentAuth.ts";
import {
  failEnvironmentAuthInvalid,
  failEnvironmentInternal,
  failEnvironmentScopeRequired,
} from "../../auth/http.ts";
import * as ServerConfig from "../../config.ts";
import * as ProjectStore from "../../orchestration-v2/ProjectStore.ts";
import * as ProjectionStore from "../../orchestration-v2/ProjectionStore.ts";
import * as ServerSettings from "../../serverSettings.ts";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import type { WorktreeCellStatus } from "../disk/insights.ts";

// What Settings › Disk takes from upstream: its request authentication (the
// planner's and the attachment import's too), the projects the person added,
// and where this app keeps its state.

/**
 * Upstream's 401 or 403 for a caller without `scope` in this environment,
 * checked as upstream's own raw routes check it; nothing for one with it.
 */
const refusal = Effect.fn("StemcellsAccess.refusal")(
  function* (scope: AuthEnvironmentScope) {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const serverAuth = yield* EnvironmentAuth.EnvironmentAuth;
    const session = yield* serverAuth.authenticateHttpRequest(request).pipe(
      Effect.catchIf(EnvironmentAuth.isServerAuthCredentialError, (error) =>
        failEnvironmentAuthInvalid(
          EnvironmentAuth.serverAuthCredentialReason(error),
          EnvironmentAuth.serverAuthDpopFailureReason(error),
        ),
      ),
      Effect.catchIf(EnvironmentAuth.isServerAuthInternalError, (error) =>
        failEnvironmentInternal("internal_error", error),
      ),
    );
    if (!session.scopes.includes(scope)) {
      return yield* failEnvironmentScopeRequired(scope);
    }
    return null;
  },
  Effect.catchTags({
    EnvironmentAuthInvalidError: HttpServerRespondable.toResponse,
    EnvironmentInternalError: HttpServerRespondable.toResponse,
    EnvironmentScopeRequiredError: HttpServerRespondable.toResponse,
  }),
);

const withScope =
  (scope: AuthEnvironmentScope) =>
  <E, R>(handler: Effect.Effect<HttpServerResponse.HttpServerResponse, E, R>) =>
    refusal(scope).pipe(
      Effect.filterOrElse(
        (refused): refused is HttpServerResponse.HttpServerResponse => refused !== null,
        () => handler,
      ),
    );

/** Runs `handler` only for a caller allowed to read this environment. */
export const withReadAccess = withScope(AuthOrchestrationReadScope);

/**
 * Runs `handler` only for a caller allowed to start work in this environment:
 * the planner spends, and the attachment import writes into upstream's store
 * (the scope upstream asks of its own uploads).
 */
export const withOperateAccess = withScope(AuthOrchestrationOperateScope);

/**
 * Runs `handler` only for a caller allowed to change who may reach this
 * environment: linking another environment to it (`peers/http.ts`), as
 * upstream asks of pairing a device.
 */
export const withAccessWrite = withScope(AuthAccessWriteScope);

/** The platform the server runs on, as upstream injects it. */
export const HostPlatform = HostProcess.Platform;

/** The home folder of the person the server runs as, as upstream injects it. */
export const HostHome = HostProcess.HomeDirectory;

export interface KnownFolders {
  /** Workspace roots of the projects the person added. */
  readonly projects: ReadonlyArray<string>;
  /** This app's state folder (`~/.stemcells`, or the dev home). */
  readonly ownState: ReadonlyArray<string>;
}

/** A reader of the known folders, current each time it runs. */
export const knownFoldersReader = Effect.gen(function* () {
  const projectStore = yield* ProjectStore.ProjectStoreV2;
  const config = yield* ServerConfig.ServerConfig;
  return projectStore.listShells().pipe(
    Effect.map((shells): KnownFolders => ({
      projects: shells.map((shell) => shell.workspaceRoot),
      ownState: [config.baseDir],
    })),
    // Without the project list the walk still measures everything else.
    Effect.catchTags({
      ProjectStoreV2Error: (error) =>
        Effect.logWarning("Disk: projects unavailable", { operation: error.operation }).pipe(
          Effect.as<KnownFolders>({ projects: [], ownState: [config.baseDir] }),
        ),
    }),
  );
});

export class WorktreesDirectoryWriteError extends Schema.TaggedError<WorktreesDirectoryWriteError>()(
  "WorktreesDirectoryWriteError",
  { cause: Schema.Defect() },
) {
  override get message(): string {
    return "Couldn't update the worktrees directory setting.";
  }
}

export interface WorktreesDirectoryStore {
  readonly get: () => Effect.Effect<string>;
  readonly set: (directory: string) => Effect.Effect<void, WorktreesDirectoryWriteError>;
}

/** Reads and writes upstream's `worktreesDirectory` server setting when settings are provided. */
export const worktreesDirectoryStore = Effect.gen(function* () {
  const settingsOpt = yield* Effect.serviceOption(ServerSettings.ServerSettingsService);
  return {
    get: () =>
      Option.isNone(settingsOpt)
        ? Effect.succeed("")
        : settingsOpt.value.getSettings.pipe(
            Effect.map((settings) => settings.worktreesDirectory),
            Effect.orElseSucceed(() => ""),
          ),
    set: (worktreesDirectory: string) =>
      Option.isNone(settingsOpt)
        ? Effect.void
        : settingsOpt.value.updateSettings({ worktreesDirectory }).pipe(
            Effect.asVoid,
            Effect.mapError((cause) => new WorktreesDirectoryWriteError({ cause })),
          ),
  } satisfies WorktreesDirectoryStore;
});

/**
 * Maps each worktree path Stemcells knows about to whether any live Cell uses it ("active") or
 * only settled/archived Cells ("settled"). Paths under managed worktree roots not in this map
 * have no Cell referencing them. Optional service so minimal test layers need not provide it.
 */
export const worktreeStatesReader = Effect.gen(function* () {
  const projections = yield* Effect.serviceOption(ProjectionStore.ProjectionStoreV2);
  if (Option.isNone(projections)) {
    return Effect.succeed(
      new Map<string, WorktreeCellStatus>() as ReadonlyMap<string, WorktreeCellStatus>,
    );
  }
  return projections.value.getShellSnapshot().pipe(
    Effect.map((snapshot): ReadonlyMap<string, WorktreeCellStatus> => {
      const states = new Map<string, WorktreeCellStatus>();
      for (const thread of [...snapshot.threads, ...snapshot.archivedThreads]) {
        const worktree = thread.worktreePath;
        if (worktree === null || thread.deletedAt !== null) continue;
        const isActive =
          thread.archivedAt === null && (thread.activeRunId !== null || thread.settledAt === null);
        // If any Cell on this worktree is still active, never downgrade it to settled.
        if (isActive || !states.has(worktree)) {
          states.set(worktree, isActive ? "active" : "settled");
        }
      }
      return states;
    }),
    Effect.orElseSucceed(
      () => new Map<string, WorktreeCellStatus>() as ReadonlyMap<string, WorktreeCellStatus>,
    ),
  );
});
