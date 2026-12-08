import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import { HttpRouter } from "effect/http";
import * as Etag from "effect/http/Etag";
import * as HttpPlatform from "effect/http/HttpPlatform";

import * as UpstreamDiskWarn from "../upstream/diskWarn.ts";
import {
  AuthOrchestrationOperateScope,
  AuthOrchestrationReadScope,
  configLayerTest,
  scopedAuth as auth,
} from "../upstream/server.fixture.ts";
import { autoPrepareFile, readAutoPrepare } from "./autoPrepare.ts";
import { attachmentsLayer, choicesLayer, drivesLayer } from "./http.ts";
import * as StemcellsAttachmentOffload from "./StemcellsAttachmentOffload.ts";
import * as StemcellsDrives from "./StemcellsDrives.ts";
import { readHiddenAt, writeHiddenAt } from "./notice.ts";

const hide = (body: unknown, scopes: string | null = AuthOrchestrationOperateScope) =>
  new Request("http://127.0.0.1/api/stemcells/disk/notice", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(scopes === null ? {} : { "x-test-scopes": scopes }),
    },
    body: JSON.stringify(body),
  });

it.layer(NodeServices.layer)("the disk notice's route", (it) => {
  it.effect("hides the notice for a caller who may start work, and shows it again", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const baseDir = yield* fs.makeTempDirectoryScoped({ prefix: "stemcells-disk-http-" });
      const config = configLayerTest(process.cwd(), baseDir).pipe(
        Layer.provide(NodeServices.layer),
      );
      const file = yield* UpstreamDiskWarn.diskNoticeFile.pipe(Effect.provide(config));
      const web = HttpRouter.toWebHandler(
        choicesLayer.pipe(
          Layer.provideMerge(auth),
          Layer.provideMerge(config),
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
      const send = (request: Request) => Effect.promise(() => web.handler(request));
      const status = (request: Request) => Effect.map(send(request), (answer) => answer.status);

      assert.strictEqual(yield* status(hide({ hiddenAt: 8e9 }, null)), 401);
      assert.strictEqual(yield* status(hide({ hiddenAt: 8e9 }, AuthOrchestrationReadScope)), 403);
      assert.strictEqual(yield* status(hide({ hiddenAt: -1 })), 400);
      assert.isNull(yield* readHiddenAt(file));

      const answer = yield* send(hide({ hiddenAt: 8e9 }));
      assert.deepStrictEqual(yield* Effect.promise(() => answer.json()), { hiddenAt: 8e9 });
      assert.strictEqual(yield* readHiddenAt(file), 8e9);
      assert.strictEqual(yield* status(hide({ hiddenAt: null })), 200);
      assert.isNull(yield* readHiddenAt(file));

      const prepare = (body: unknown, scopes: string | null = AuthOrchestrationOperateScope) =>
        new Request("http://127.0.0.1/api/stemcells/disk/auto-prepare", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            ...(scopes === null ? {} : { "x-test-scopes": scopes }),
          },
          body: JSON.stringify(body),
        });
      const stateDir = yield* UpstreamDiskWarn.diskStateDir.pipe(Effect.provide(config));
      const prepFile = autoPrepareFile(stateDir);
      assert.strictEqual(yield* status(prepare({ enabled: true }, null)), 401);
      assert.strictEqual(
        yield* status(prepare({ enabled: true }, AuthOrchestrationReadScope)),
        403,
      );
      assert.strictEqual(yield* status(prepare({ enabled: "yes" })), 400);
      const onAnswer = yield* send(prepare({ enabled: true }));
      assert.strictEqual(onAnswer.status, 200);
      assert.deepStrictEqual(yield* Effect.promise(() => onAnswer.json()), { enabled: true });
      assert.strictEqual((yield* readAutoPrepare(prepFile)).enabled, true);
      assert.strictEqual(yield* status(prepare({ enabled: false })), 200);
      assert.strictEqual((yield* readAutoPrepare(prepFile)).enabled, false);
    }).pipe(Effect.scoped),
  );

  it.effect("names a drive by its id: reading needs read access, opening one operate access", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const baseDir = yield* fs.makeTempDirectoryScoped({ prefix: "stemcells-drives-http-" });
      const config = configLayerTest(process.cwd(), baseDir).pipe(
        Layer.provide(NodeServices.layer),
      );
      const asked: Array<string> = [];
      const drive = {
        id: "00000000-0000-4000-8000-00000000000B",
        name: "Backup",
        role: "external",
        total: 1e12,
        free: 9e11,
        detail: null,
        lookInside: false,
        canLookInside: true,
      } as const;
      const drives = Layer.succeed(StemcellsDrives.StemcellsDrives, {
        list: () =>
          Effect.succeed([
            { ...drive, id: "startup", role: "startup", free: 8e9, canLookInside: false },
            drive,
          ]),
        look: ({ id }) => {
          asked.push(id);
          return Effect.succeed(
            id === drive.id
              ? {
                  drive,
                  scanning: false,
                  counted: 0,
                  measuredAt: null,
                  partial: false,
                  denied: false,
                  folders: [],
                }
              : null,
          );
        },
        setLookInside: ({ id, on }) =>
          Effect.succeed(id === drive.id ? { ...drive, lookInside: on } : null),
        place: () => Effect.succeed(null),
        machine: () => Effect.succeed(null),
      });
      const web = HttpRouter.toWebHandler(
        drivesLayer.pipe(
          Layer.provideMerge(drives),
          Layer.provideMerge(auth),
          Layer.provideMerge(config),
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
      const status = (path: string, scopes: string | null, body?: unknown) =>
        Effect.promise(() =>
          web.handler(
            new Request(`http://127.0.0.1/api/stemcells/disk/${path}`, {
              method: body === undefined ? "GET" : "POST",
              headers: {
                "content-type": "application/json",
                ...(scopes === null ? {} : { "x-test-scopes": scopes }),
              },
              ...(body === undefined ? {} : { body: JSON.stringify(body) }),
            }),
          ),
        ).pipe(Effect.map((answer) => answer.status));

      const read = AuthOrchestrationReadScope;
      assert.strictEqual(yield* status("drives", null), 401);
      assert.strictEqual(yield* status("drives", read), 200);
      assert.strictEqual(yield* status(`drive?id=${drive.id}`, read), 200);
      assert.strictEqual(yield* status("drive?id=%2FUsers%2Fperson", read), 404);
      assert.strictEqual(yield* status("drive", read), 404);
      assert.deepStrictEqual(asked, [drive.id, "/Users/person"]);

      // Reading a roomy drive says nothing about the startup disk the phone's notice is hidden for.
      const noticeFile = yield* UpstreamDiskWarn.diskNoticeFile.pipe(Effect.provide(config));
      yield* writeHiddenAt(noticeFile, 8e9);
      assert.strictEqual(yield* status(`drive?id=${drive.id}`, read), 200);
      assert.strictEqual(yield* readHiddenAt(noticeFile), 8e9);
      yield* writeHiddenAt(noticeFile, null);

      const open = { id: drive.id, on: true };
      assert.strictEqual(yield* status("drive/look-inside", null, open), 401);
      assert.strictEqual(yield* status("drive/look-inside", read, open), 403);
      const operate = AuthOrchestrationOperateScope;
      assert.strictEqual(yield* status("drive/look-inside", operate, open), 200);
      assert.strictEqual(
        yield* status("drive/look-inside", operate, { id: "/tmp", on: true }),
        404,
      );
      assert.strictEqual(yield* status("drive/look-inside", operate, { id: 7 }), 400);
    }).pipe(Effect.scoped),
  );
});

it.layer(NodeServices.layer)("the attachments offload routes", (it) => {
  it.effect("enforces read and operate scopes, validates bodies, and surfaces conflicts", () =>
    Effect.gen(function* () {
      const offloadCalls: Array<string> = [];
      let backCalls = 0;
      const stub = Layer.succeed(
        StemcellsAttachmentOffload.StemcellsAttachmentOffload,
        StemcellsAttachmentOffload.StemcellsAttachmentOffload.of({
          status: () =>
            Effect.succeed({
              localBytes: 1024,
              localCount: 2,
              offloadedBytes: null,
              offloadedCount: null,
              eligibleDrives: [],
              job: null,
              last: null,
            }),
          offload: (driveId) => {
            if (driveId === "missing") {
              return Effect.fail(
                new StemcellsAttachmentOffload.AttachmentOffloadError({
                  reason: "That drive isn't connected anymore.",
                }),
              );
            }
            offloadCalls.push(driveId);
            return Effect.void;
          },
          bringBack: () => {
            backCalls += 1;
            return Effect.void;
          },
        }),
      );
      const web = HttpRouter.toWebHandler(
        attachmentsLayer.pipe(
          Layer.provideMerge(stub),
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

      const send = (path: string, scopes: string | null, body?: unknown) =>
        Effect.promise(() =>
          web.handler(
            new Request(`http://127.0.0.1/api/stemcells/disk/${path}`, {
              method: body === undefined ? "GET" : "POST",
              headers: {
                ...(body === undefined ? {} : { "content-type": "application/json" }),
                ...(scopes === null ? {} : { "x-test-scopes": scopes }),
              },
              ...(body === undefined ? {} : { body: JSON.stringify(body) }),
            }),
          ),
        );

      const read = AuthOrchestrationReadScope;
      const operate = AuthOrchestrationOperateScope;

      assert.strictEqual((yield* send("attachments", null)).status, 401);
      const got = yield* send("attachments", read);
      assert.strictEqual(got.status, 200);
      const gotBody = (yield* Effect.promise(() => got.json())) as { readonly localCount: number };
      assert.strictEqual(gotBody.localCount, 2);

      assert.strictEqual((yield* send("attachments/offload", null, { driveId: "d1" })).status, 401);
      assert.strictEqual((yield* send("attachments/offload", read, { driveId: "d1" })).status, 403);
      assert.strictEqual(
        (yield* send("attachments/offload", operate, { driveId: 42 })).status,
        400,
      );

      const conflict = yield* send("attachments/offload", operate, { driveId: "missing" });
      assert.strictEqual(conflict.status, 409);
      assert.deepStrictEqual(yield* Effect.promise(() => conflict.json()), {
        reason: "That drive isn't connected anymore.",
      });

      const started = yield* send("attachments/offload", operate, { driveId: "d1" });
      assert.strictEqual(started.status, 202);
      assert.deepStrictEqual(offloadCalls, ["d1"]);

      assert.strictEqual((yield* send("attachments/back", read, {})).status, 403);
      assert.strictEqual((yield* send("attachments/back", operate, {})).status, 202);
      assert.strictEqual(backCalls, 1);
    }).pipe(Effect.scoped),
  );
});
