import * as NodeServices from "@effect/platform-node/NodeServices";
import { ProjectId, ThreadId } from "@t3tools/contracts";
import * as HostProcess from "@t3tools/shared/HostProcess";
import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";

import * as ServerConfig from "../../config.ts";
import * as GitWorkflowService from "../../git/GitWorkflowService.ts";
import * as ProjectService from "../../project/ProjectService.ts";
import * as ServerSettings from "../../serverSettings.ts";
import {
  managedWorktreesDirectories,
  resolveWorktreesDirectory,
} from "../../worktreesDirectory.ts";
import { makeRestoreMissingWorktree } from "../../workspace/restoreMissingWorktree.ts";
import * as TaskFolders from "../../workspace/TaskFolders.ts";

// Contract tests for the external worktree volume seams in upstream's worktree resolver and restore.

const MISSING_EXTERNAL_MOUNT = "/Volumes/__stemcells_missing_drive_test__";
const MISSING_EXTERNAL_ROOT = `${MISSING_EXTERNAL_MOUNT}/Stemcells/machine/worktrees`;

it.layer(NodeServices.layer)("external worktree volume seams", (it) => {
  it.effect(
    "resolveWorktreesDirectory falls back to defaultDir for unmounted volumes while managedWorktreesDirectories keeps them",
    () =>
      Effect.gen(function* () {
        if ((yield* HostProcess.Platform) !== "darwin") return;
        const path = yield* Path.Path;
        const defaultDir = "/Users/person/.stemcells/worktrees";
        assert.strictEqual(
          resolveWorktreesDirectory(MISSING_EXTERNAL_ROOT, defaultDir, path, "/Users/person"),
          defaultDir,
        );
        const managed = managedWorktreesDirectories(
          { worktreesDirectory: MISSING_EXTERNAL_ROOT, previousWorktreesDirectories: [] },
          defaultDir,
          path,
          "/Users/person",
        );
        assert.deepStrictEqual(managed, [defaultDir, MISSING_EXTERNAL_ROOT]);
      }),
  );

  it.effect(
    "restoreMissingWorktree refuses to prune or recreate a worktree on an unmounted external drive",
    () =>
      Effect.gen(function* () {
        if ((yield* HostProcess.Platform) !== "darwin") return;
        let pruned = false;
        let created = false;
        const restore = yield* makeRestoreMissingWorktree.pipe(
          Effect.provide(
            Layer.mergeAll(
              Layer.mock(ServerConfig.ServerConfig)({
                baseDir: "/tmp/stemcells-base",
                worktreesDir: "/tmp/stemcells-base/worktrees",
              } as ServerConfig.ServerConfig["Service"]),
              Layer.mock(ServerSettings.ServerSettingsService)({
                getSettings: Effect.succeed({
                  worktreesDirectory: MISSING_EXTERNAL_ROOT,
                  previousWorktreesDirectories: [],
                } as never),
              }),
              Layer.mock(ProjectService.ProjectService)({}),
              Layer.mock(TaskFolders.TaskFolders)({}),
              Layer.mock(GitWorkflowService.GitWorkflowService)({
                pruneWorktrees: () =>
                  Effect.sync(() => {
                    pruned = true;
                  }),
                createWorktree: () =>
                  Effect.sync(() => {
                    created = true;
                  }) as never,
              }),
            ),
          ),
        );

        const error = yield* restore({
          id: ThreadId.make("thread-1"),
          projectId: ProjectId.make("project-1"),
          worktreePath: `${MISSING_EXTERNAL_ROOT}/repo/branch-abc`,
          branch: "stemcells/test",
        }).pipe(Effect.flip);

        assert.strictEqual(error._tag, "WorktreeRecreateError");
        assert.include(error.message, "__stemcells_missing_drive_test__");
        assert.include(error.message, "isn't connected");
        assert.isFalse(pruned);
        assert.isFalse(created);
      }),
  );
});
