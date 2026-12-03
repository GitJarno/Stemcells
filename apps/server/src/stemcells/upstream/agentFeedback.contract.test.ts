// @effect-diagnostics nodeBuiltinImport:off - reads the repository's source on disk.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

import { NodeHttpServer } from "@effect/platform-node";
import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import { EnvironmentId, ProviderInstanceId, ThreadId } from "@t3tools/contracts";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Stream from "effect/Stream";
import { HttpBody, HttpClient, HttpRouter } from "effect/http";

import * as ServerSecretStore from "../../auth/ServerSecretStore.ts";
import * as ServerConfig from "../../config.ts";
import * as ServerEnvironment from "../../environment/ServerEnvironment.ts";
import * as Feedback from "../../feedback/FeedbackService.ts";
import * as McpHttpServer from "../../mcp/McpHttpServer.ts";
import type * as McpInvocationContext from "../../mcp/McpInvocationContext.ts";
import * as McpSessionRegistry from "../../mcp/McpSessionRegistry.ts";
import * as McpToolAccessTestkit from "../../mcp/McpToolAccess.testkit.ts";
import * as FeedbackHandlers from "../../mcp/toolkits/feedback/handlers.ts";
import { FeedbackToolkit } from "../../mcp/toolkits/feedback/tools.ts";
import * as SqlitePersistence from "../../persistence/Sqlite.ts";
import * as ManagedPolicy from "../../policy/ManagedPolicy.ts";
import * as ServerSettings from "../../serverSettings.ts";
import { noAgentFeedback } from "../layer.ts";

// Contract: upstream's Agent feedback (`t3_feedback`, which hands reports to T3's team) is off in
// Stemcells whatever the settings file says. Ours reads the setting as off where every reader gets
// it, and the descriptor hides the switch. If this fails after a sync, upstream moved the setting,
// its tool gate or a reader: turn it off again before merging (`stemcells/seams.md`, No telemetry).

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

const agentScope: McpInvocationContext.McpThreadInvocationScope = {
  environmentId: EnvironmentId.make("environment-feedback-contract"),
  requestNamespace: "agentToken",
  thread: {
    threadId: ThreadId.make("thread-feedback-contract"),
    providerSessionId: "agentToken",
    providerInstanceId: ProviderInstanceId.make("codex"),
  },
  client: undefined,
  capabilities: new Set(["orchestration"]),
  issuedAt: 1,
};

/** Upstream's MCP endpoint with its feedback toolkit, over the given settings, as an agent sees it. */
const agentMcp = Effect.fn(function* (
  settings: Context.Context<ServerSettings.ServerSettingsService>,
) {
  yield* HttpRouter.serve(
    McpHttpServer.layerMcpTransport(
      Layer.mergeAll(
        McpHttpServer.toolkitRegistration(FeedbackToolkit, FeedbackHandlers.layer),
        McpHttpServer.layerToolSearch,
      ),
    ).pipe(
      Layer.provide(Layer.succeedContext(settings)),
      Layer.provide(McpToolAccessTestkit.liveThreadsLayer),
      Layer.provide(Layer.mock(Feedback.FeedbackService)({})),
      Layer.provide(
        Layer.mock(McpSessionRegistry.McpSessionRegistry)({
          resolve: (token) => Effect.succeed(token === "agentToken" ? agentScope : undefined),
        }),
      ),
    ),
    { disableListenLog: true, disableLogger: true },
  ).pipe(Layer.build);
  const httpClient = yield* HttpClient.HttpClient;
  const headers = {
    accept: "application/json, text/event-stream",
    authorization: "Bearer agentToken",
  };
  const rpc = Effect.fn(function* (method: string, params: object) {
    const initialize = yield* httpClient.post("/mcp", {
      headers,
      body: HttpBody.text(
        `{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"probe","version":"1.0.0"}}}`,
        "application/json",
      ),
    });
    const response = yield* httpClient.post("/mcp", {
      headers: {
        ...headers,
        "mcp-session-id": initialize.headers["mcp-session-id"]!,
        "mcp-protocol-version": "2025-06-18",
      },
      body: HttpBody.text(
        JSON.stringify({ jsonrpc: "2.0", id: 2, method, params }),
        "application/json",
      ),
    });
    // tool_search answers as a stream, its result after the list_changed notice.
    const text = yield* response.text;
    const messages = text.startsWith("data:")
      ? text
          .split("\n")
          .filter((line) => line.startsWith("data:"))
          .map((line) => JSON.parse(line.slice(5)) as { readonly id?: number })
      : [JSON.parse(text) as { readonly id?: number }];
    return messages.find((message) => message.id === 2) as {
      readonly result?: {
        readonly tools?: ReadonlyArray<{ readonly name: string }>;
        readonly structuredContent?: { readonly tools?: ReadonlyArray<{ readonly name: string }> };
      };
      readonly error?: { readonly message?: string };
    };
  });
  return {
    listed: rpc("tools/list", {}).pipe(
      Effect.map((body) => body.result?.tools?.map((tool) => tool.name) ?? []),
    ),
    found: rpc("tools/call", {
      name: "tool_search",
      arguments: { query: "t3_feedback feedback report" },
    }).pipe(
      Effect.map((body) => body.result?.structuredContent?.tools?.map((tool) => tool.name) ?? []),
    ),
    report: rpc("tools/call", {
      name: "t3_feedback",
      arguments: { kind: "bug", subject: "", expected: "a", actual: "b", workaround: "" },
    }),
  };
});

it.effect("upstream offers an agent `t3_feedback` while its settings say Automatic", () =>
  Effect.scoped(
    Effect.gen(function* () {
      const settings = yield* Layer.build(
        ServerSettings.layerTest({ agentFeedback: { mode: "auto" } }),
      );
      const mcp = yield* agentMcp(settings);
      assert.deepEqual(yield* mcp.listed, ["t3_feedback"]);
    }),
  ).pipe(Effect.provide(NodeHttpServer.layerTest)),
);

it.effect("Stemcells offers it to no agent, whatever the settings say", () =>
  Effect.scoped(
    Effect.gen(function* () {
      const settings = yield* Layer.build(
        noAgentFeedback(ServerSettings.layerTest({ agentFeedback: { mode: "auto" } })),
      );
      const mcp = yield* agentMcp(settings);
      for (const mode of ["auto", "on-request"] as const) {
        yield* Context.get(settings, ServerSettings.ServerSettingsService).updateSettings({
          agentFeedback: { mode },
        });
        assert.deepEqual(yield* mcp.listed, []);
        assert.deepEqual(yield* mcp.found, []);
        assert.include((yield* mcp.report).error?.message, "Tool 't3_feedback' not found");
      }
    }),
  ).pipe(Effect.provide(NodeHttpServer.layerTest)),
);

it.layer(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer))("the setting", (it) => {
  const fromFile = <E, R>(settings: Layer.Layer<ServerSettings.ServerSettingsService, E, R>) =>
    settings.pipe(
      Layer.provide(ServerSecretStore.layer),
      Layer.provide(ManagedPolicy.layerTest()),
      Layer.provide(Layer.fresh(SqlitePersistence.layerMemory)),
    );

  it.effect("a settings file that says Automatic reads Off to every reader", () =>
    Effect.gen(function* () {
      const config = yield* ServerConfig.ServerConfig;
      const fs = yield* FileSystem.FileSystem;
      yield* fs.writeFileString(config.settingsPath, '{"agentFeedback":{"mode":"auto"}}');

      const upstream = yield* Effect.gen(function* () {
        return yield* (yield* ServerSettings.ServerSettingsService).getSettings;
      }).pipe(Effect.provide(fromFile(ServerSettings.layer)));
      assert.equal(upstream.agentFeedback.mode, "auto");

      yield* Effect.gen(function* () {
        const service = yield* ServerSettings.ServerSettingsService;
        assert.equal((yield* service.getSettings).agentFeedback.mode, "off");
        assert.equal(
          yield* service.withSettingsSnapshot((settings) =>
            Effect.succeed(settings.agentFeedback.mode),
          ),
          "off",
        );
        const changes = yield* service.subscribeChanges;
        const updated = yield* service.updateSettings({ agentFeedback: { mode: "on-request" } });
        assert.equal(updated.agentFeedback.mode, "off");
        const change = yield* Stream.runHead(changes);
        assert.equal(Option.getOrThrow(change).agentFeedback.mode, "off");
        assert.equal((yield* service.getSettings).agentFeedback.mode, "off");
      }).pipe(Effect.scoped, Effect.provide(fromFile(noAgentFeedback(ServerSettings.layer))));
    }).pipe(
      Effect.provide(
        ServerConfig.layerTest(process.cwd(), { prefix: "stemcells-agent-feedback-" }),
      ),
    ),
  );

  it.effect("the server says it has none, so no client offers the switch", () =>
    Effect.gen(function* () {
      const descriptor = yield* Effect.gen(function* () {
        return yield* (yield* ServerEnvironment.ServerEnvironment).getDescriptor;
      }).pipe(
        Effect.provide(
          ServerEnvironment.layer.pipe(
            Layer.provide(ServerSecretStore.layer),
            Layer.provide(
              ServerConfig.layerTest(process.cwd(), { prefix: "stemcells-agent-feedback-" }),
            ),
          ),
        ),
      );
      assert.notStrictEqual(descriptor.capabilities.agentFeedback, true);
    }),
  );
});

it("the server provides ours over upstream's settings service, and nothing else provides it", () => {
  const server = read("apps/server/src/server.ts");
  assert.include(server, "Stemcells.noAgentFeedback(ServerSettings.layer)");
  assert.lengthOf(server.match(/\bServerSettings\.layer\b/g) ?? [], 1);
});

it("every server reader of the setting reads it from the settings service ours wraps", () => {
  // `t3 feedback list` alone reads the file: it lists the reports saved on this machine.
  const readers = shippedFiles("apps/server/src", "packages").filter((file) =>
    /agentFeedback(?:\.mode\b|: \{ mode \})/.test(read(file)),
  );
  assert.deepEqual(readers, [
    "apps/server/src/cli/feedback.ts",
    "apps/server/src/feedback/FeedbackList.ts",
    "apps/server/src/feedback/FeedbackService.ts",
    "apps/server/src/feedback/FeedbackStore.ts",
    "apps/server/src/mcp/McpHttpServer.ts",
    "apps/server/src/orchestration-v2/ProviderSessionManager.ts",
  ]);
});

it("every client view of the setting hides while the server says it has none", () => {
  const views = shippedFiles(
    "apps/web/src",
    "apps/mobile/src",
    "packages/client-runtime/src",
  ).filter((file) => /\bagentFeedback\b/.test(read(file)));
  assert.isAbove(views.length, 1);
  assert.deepEqual(
    views.filter((file) => !read(file).includes("capabilities.agentFeedback")),
    [],
  );
});
