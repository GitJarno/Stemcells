import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import { HttpRouter } from "effect/http";
import * as Etag from "effect/http/Etag";
import * as HttpPlatform from "effect/http/HttpPlatform";

import {
  AuthOrchestrationOperateScope,
  AuthOrchestrationReadScope,
  scopedAuth as auth,
} from "../upstream/server.fixture.ts";
import { worktreesLayer } from "./http.ts";
import * as StemcellsDrives from "./StemcellsDrives.ts";
import * as StemcellsWorktreeDrive from "./StemcellsWorktreeDrive.ts";
import { worktreeDriveFile } from "./worktreeDrive.ts";

const MACHINE_ID = "11111111-1111-4111-8111-111111111111";
const APFS_ID = "22222222-2222-4222-8222-222222222222";
const EXFAT_ID = "33333333-3333-4333-8333-333333333333";
const NO_OWNERS_ID = "44444444-4444-4444-8444-444444444444";

it.layer(NodeServices.layer)("StemcellsWorktreeDrive", (it) => {
  it.effect(
    "switches to an eligible APFS drive, follows renames, detects unplug, and returns",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "stemcells-wt-drive-" });
        const stateDir = `${root}/state`;
        const mountA = `${root}/External Drive`;
        const mountB = `${root}/ExternalSSD`;
        const exfatMount = `${root}/Flash`;
        yield* fs.makeDirectory(stateDir, { recursive: true });
        yield* fs.makeDirectory(mountA, { recursive: true });
        yield* fs.makeDirectory(mountB, { recursive: true });
        yield* fs.makeDirectory(exfatMount, { recursive: true });

        let connected = true;
        let currentMount = mountA;
        let currentName = "External Drive";
        let configuredDir = "";

        const makePlace = (id: string): StemcellsDrives.DrivePlace | null => {
          if (id === APFS_ID && connected) {
            return {
              drive: {
                id: APFS_ID,
                name: currentName,
                role: "external",
                total: 1e12,
                free: 3e11,
                detail: "USB · APFS",
                lookInside: false,
                canLookInside: true,
                slowLink: true,
              },
              mount: currentMount,
              filesystem: "apfs",
              owners: true,
              slowLink: true,
            };
          }
          if (id === EXFAT_ID) {
            return {
              drive: {
                id: EXFAT_ID,
                name: "Flash",
                role: "external",
                total: 1e11,
                free: 5e10,
                detail: "USB · ExFAT",
                lookInside: false,
                canLookInside: true,
              },
              mount: exfatMount,
              filesystem: "exfat",
              owners: null,
              slowLink: false,
            };
          }
          if (id === NO_OWNERS_ID) {
            return {
              drive: {
                id: NO_OWNERS_ID,
                name: "NoOwners",
                role: "external",
                total: 1e11,
                free: 5e10,
                detail: "USB · APFS",
                lookInside: false,
                canLookInside: true,
              },
              mount: exfatMount,
              filesystem: "apfs",
              owners: false,
              slowLink: false,
            };
          }
          return null;
        };

        const drives: StemcellsDrives.StemcellsDrives["Service"] = {
          list: () =>
            Effect.succeed([
              {
                id: StemcellsDrives.STARTUP_DRIVE,
                name: "This Mac",
                role: "startup",
                total: 5e11,
                free: 1e10,
                detail: "APFS",
                lookInside: true,
                canLookInside: false,
              },
              ...[APFS_ID, EXFAT_ID, NO_OWNERS_ID]
                .map(makePlace)
                .filter((p): p is StemcellsDrives.DrivePlace => p !== null)
                .map((p) => p.drive),
            ]),
          look: () => Effect.succeed(null),
          setLookInside: () => Effect.succeed(null),
          place: (id) => Effect.succeed(makePlace(id)),
          machine: () => Effect.succeed(MACHINE_ID),
        };

        const service = yield* StemcellsWorktreeDrive.makeWorktreeDrive({
          file: worktreeDriveFile(stateDir),
          platform: "darwin",
          drives,
          store: {
            get: () => Effect.succeed(configuredDir),
            set: (next) =>
              Effect.sync(() => {
                configuredDir = next;
              }),
          },
          isMounted: () => false,
        });

        const initial = yield* service.status();
        assert.strictEqual(initial.where, "startup");
        assert.strictEqual(initial.eligibleDrives.length, 1);
        assert.strictEqual(initial.eligibleDrives[0]?.id, APFS_ID);
        assert.strictEqual(initial.eligibleDrives[0]?.slowLink, true);

        // ExFAT and ignore-ownership drives are refused with actionable messages.
        const exfatError = yield* service.choose(EXFAT_ID).pipe(Effect.flip);
        assert.include(exfatError.reason, "APFS");
        const ownersError = yield* service.choose(NO_OWNERS_ID).pipe(Effect.flip);
        assert.include(ownersError.reason, "Ignore ownership");

        // Switch to the APFS drive.
        const chosen = yield* service.choose(APFS_ID);
        const expectedA = `${mountA}/Stemcells/${MACHINE_ID}/worktrees`;
        assert.strictEqual(chosen.where, "drive");
        assert.strictEqual(chosen.path, expectedA);
        assert.strictEqual(configuredDir, expectedA);
        assert.strictEqual(chosen.drive?.connected, true);
        assert.strictEqual(chosen.drive?.slowLink, true);
        assert.strictEqual(chosen.spaceInPath, true);
        assert.strictEqual(chosen.fallbackActive, false);
        assert.isTrue(yield* fs.exists(expectedA));

        // Unplugging marks fallbackActive while keeping the remembered drive.
        connected = false;
        const unplugged = yield* service.status();
        assert.strictEqual(unplugged.where, "drive");
        assert.strictEqual(unplugged.drive?.connected, false);
        assert.strictEqual(unplugged.fallbackActive, true);

        // Reconnecting under a renamed mount automatically updates worktreesDirectory.
        connected = true;
        currentMount = mountB;
        currentName = "ExternalSSD";
        const renamed = yield* service.status();
        const expectedB = `${mountB}/Stemcells/${MACHINE_ID}/worktrees`;
        assert.strictEqual(renamed.where, "drive");
        assert.strictEqual(renamed.path, expectedB);
        assert.strictEqual(configuredDir, expectedB);
        assert.strictEqual(renamed.drive?.name, "ExternalSSD");
        assert.strictEqual(renamed.spaceInPath, false);

        // Returning to startup clears both the setting and the drive record.
        const back = yield* service.choose(null);
        assert.strictEqual(back.where, "startup");
        assert.strictEqual(back.path, null);
        assert.strictEqual(configuredDir, "");
        assert.isFalse(yield* fs.exists(worktreeDriveFile(stateDir)));
      }).pipe(Effect.scoped),
  );

  it.effect("gates GET and POST /api/stemcells/disk/worktrees by scope and maps errors", () =>
    Effect.gen(function* () {
      let current: StemcellsWorktreeDrive.WorktreeDriveStatus = {
        where: "startup",
        path: null,
        fallbackActive: false,
        spaceInPath: false,
        eligibleDrives: [],
      };
      const serviceLayer = Layer.succeed(StemcellsWorktreeDrive.StemcellsWorktreeDrive, {
        status: () => Effect.succeed(current),
        choose: (driveId) =>
          driveId === "bad"
            ? Effect.fail(
                new StemcellsWorktreeDrive.WorktreeDriveError({ reason: "Drive isn't APFS." }),
              )
            : Effect.sync(() => {
                current = {
                  ...current,
                  where: driveId === null ? "startup" : "drive",
                  path: driveId === null ? null : "/Volumes/Ext/Stemcells/m/worktrees",
                };
                return current;
              }),
      });
      const web = HttpRouter.toWebHandler(
        worktreesLayer.pipe(
          Layer.provideMerge(serviceLayer),
          Layer.provideMerge(auth),
          Layer.provideMerge(
            HttpPlatform.layer.pipe(
              Layer.provideMerge(NodeServices.layer),
              Layer.provideMerge(Etag.layerWeak),
            ),
          ),
          Layer.provide(NodeServices.layer),
        ),
        { disableLogger: true },
      );
      yield* Effect.addFinalizer(() => Effect.promise(() => web.dispose()));

      const get = (scopes: string | null) =>
        Effect.promise(() =>
          web.handler(
            new Request("http://127.0.0.1/api/stemcells/disk/worktrees", {
              headers: scopes === null ? {} : { "x-test-scopes": scopes },
            }),
          ),
        );
      const post = (body: unknown, scopes: string | null) =>
        Effect.promise(() =>
          web.handler(
            new Request("http://127.0.0.1/api/stemcells/disk/worktrees", {
              method: "POST",
              headers: {
                "content-type": "application/json",
                ...(scopes === null ? {} : { "x-test-scopes": scopes }),
              },
              body: JSON.stringify(body),
            }),
          ),
        );

      assert.strictEqual((yield* get(null)).status, 401);
      assert.strictEqual((yield* get(AuthOrchestrationReadScope)).status, 200);
      assert.strictEqual((yield* post({ driveId: APFS_ID }, null)).status, 401);
      assert.strictEqual(
        (yield* post({ driveId: APFS_ID }, AuthOrchestrationReadScope)).status,
        403,
      );
      assert.strictEqual(
        (yield* post({ driveId: 123 }, AuthOrchestrationOperateScope)).status,
        400,
      );

      const refused = yield* post({ driveId: "bad" }, AuthOrchestrationOperateScope);
      assert.strictEqual(refused.status, 409);
      assert.deepStrictEqual(yield* Effect.promise(() => refused.json()), {
        reason: "Drive isn't APFS.",
      });

      const ok = yield* post({ driveId: APFS_ID }, AuthOrchestrationOperateScope);
      assert.strictEqual(ok.status, 200);
      const okBody = yield* Effect.promise(() => ok.json() as Promise<{ where: string }>);
      assert.strictEqual(okBody.where, "drive");
    }).pipe(Effect.scoped),
  );
});
