// oxlint-disable effecttsgo/node-builtin-import -- reads the repository's source on disk.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import * as ServerSecretStore from "../../auth/ServerSecretStore.ts";
import * as ServerConfig from "../../config.ts";
import * as ServerEnvironment from "../../environment/ServerEnvironment.ts";
import * as ServerSettings from "../../serverSettings.ts";

// Contract: upstream's Agent feedback (`t3_feedback`, reports meant for T3's team) is never offered
// in Stemcells, and a report made anyway leaves only through the analytics service, which is a
// no-op here. If this fails after a sync, upstream moved the switch or gave reports another way
// out: turn it off again before merging (`stemcells/seams.md`, No telemetry).

const repoRoot = NodePath.resolve(
  NodePath.dirname(NodeURL.fileURLToPath(import.meta.url)),
  "../../../../..",
);

const shippedFiles = (...paths: ReadonlyArray<string>) =>
  NodeChildProcess.execFileSync("git", ["ls-files", "--", ...paths], {
    cwd: repoRoot,
    encoding: "utf8",
  })
    .split("\n")
    .filter((file) => /\.[cm]?[jt]sx?$/.test(file))
    .filter((file) => !/\.(?:test|spec|testkit)\.[cm]?[jt]sx?$/.test(file))
    .filter((file) => !file.includes("/stemcells/"));

const read = (file: string) => NodeFS.readFileSync(NodePath.join(repoRoot, file), "utf8");

it.layer(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer))("Agent feedback", (it) => {
  it.effect("the server says it has none, so no client offers the switch", () =>
    Effect.gen(function* () {
      const descriptor = yield* Effect.gen(function* () {
        return yield* (yield* ServerEnvironment.ServerEnvironment).getDescriptor;
      }).pipe(
        Effect.provide(
          ServerEnvironment.layer.pipe(
            Layer.provide(ServerSecretStore.layer),
            Layer.provide(ServerSettings.ServerSettingsService.layerTest()),
            Layer.provide(
              ServerConfig.layerTest(process.cwd(), { prefix: "stemcells-agent-feedback-" }),
            ),
          ),
        ),
      );
      assert.strictEqual(descriptor.capabilities.agentFeedback, false);
    }),
  );
});

it("every client view of the setting hides while the server says it has none", () => {
  const views = shippedFiles(
    "apps/web/src",
    "apps/mobile/src",
    "packages/client-runtime/src",
  ).filter((file) => /\bagentFeedback\b/.test(read(file)));
  assert.isAbove(views.length, 1);
  assert.deepEqual(
    views.filter(
      (file) =>
        // SettingInheritance only formats a value passed in by a view that already gates on capabilities.agentFeedback.
        file !== "apps/web/src/components/settings/SettingInheritance.tsx" &&
        !read(file).includes("capabilities.agentFeedback"),
    ),
    [],
  );
});

it("a report leaves only through the analytics service", () => {
  const feedback = shippedFiles("apps/server/src/feedback");
  assert.include(read("apps/server/src/feedback/FeedbackStore.ts"), "analytics.record(");
  assert.deepEqual(
    feedback.filter((file) =>
      /\bfetch\(|HttpClient|https?:\/\/|node:https?|WebSocket/.test(read(file)),
    ),
    [],
  );
});
