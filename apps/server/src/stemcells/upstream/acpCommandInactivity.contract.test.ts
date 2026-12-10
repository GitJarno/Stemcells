/**
 * Pins our seam in `packages/provider-acp/src/server/adapter.ts`: a command tool call whose
 * completion update was lost cannot pause `promptInactivityTimeout` forever when `session/prompt`
 * also never settles. It waits through `postSettleCommandHold.timeout`, then retires and checks
 * `watchPromptOutcome`, while non-command tools (such as schedules) still pause indefinitely.
 */
import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, describe, it } from "@effect/vitest";
import {
  ProviderDriverKind,
  ProviderInstanceId,
  ProviderSessionId,
  ThreadId,
} from "@t3tools/contracts";
import * as AcpSessionRuntime from "@t3tools/provider-acp/server/AcpSessionRuntime";
import { AcpProviderCapabilitiesV2, makeAcpAdapterV2 } from "@t3tools/provider-acp/server/adapter";
import * as IdAllocator from "@t3tools/provider-core/server/IdAllocator";
import * as McpProviderSessions from "@t3tools/provider-core/server/McpProviderSessions";
import * as ProviderAdapter from "@t3tools/provider-core/server/ProviderAdapter";
import * as TestProviderHost from "@t3tools/provider-testing/TestProviderHost";
import { resolveSelfInvocation } from "@t3tools/shared/nodeRuntime";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Stream from "effect/Stream";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";
import * as TestClock from "effect/testing/TestClock";
import type * as EffectAcpSchema from "effect-acp/compat";

import { makeTurnInput } from "../../orchestration-v2/Adapters/AcpAdapterV2.testkit.ts";
import { antigravityCommandOutlivesPrompt } from "../../provider/acp/AntigravityProtocol.ts";
import * as DocumentText from "../../provider/DocumentText.ts";

const DRIVER = ProviderDriverKind.make("antigravity");

const layerHost = TestProviderHost.layer().pipe(
  Layer.provide(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer)),
);

const layerTest = Layer.mergeAll(
  DocumentText.layer.pipe(Layer.provide(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer))),
  NodeServices.layer,
  NodeCrypto.layer,
  IdAllocator.layer,
  McpProviderSessions.layer,
  layerHost,
);

const makeHarness = Effect.fnUntraced(function* (input: {
  readonly outcome: "completed" | undefined;
}) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const path = yield* Path.Path;
  const mockAgentPath = yield* path.fromFileUrl(
    new URL("../../../scripts/acp-mock-agent.ts", import.meta.url),
  );
  const natives: Array<AcpSessionRuntime.AcpSessionRuntime["Service"]> = [];
  const instanceId = ProviderInstanceId.make("antigravity-command-inactivity");
  let ordinal = 0;

  const adapter = yield* makeAcpAdapterV2({
    instanceId,
    flavor: {
      driver: DRIVER,
      capabilities: AcpProviderCapabilitiesV2,
      promptInactivityTimeout: "15 minutes",
      postSettleCommandHold: {
        timeout: "30 minutes",
        isCommand: antigravityCommandOutlivesPrompt,
      },
      watchPromptOutcome: () =>
        Effect.succeed((_result, options) =>
          Effect.succeed(options?.retired === true ? input.outcome : undefined),
        ),
      makeRuntime: (runtimeInput) =>
        Effect.gen(function* () {
          ordinal += 1;
          const context = yield* Layer.build(
            AcpSessionRuntime.layer({
              ...runtimeInput,
              spawn: {
                command: process.execPath,
                args: [mockAgentPath],
                cwd: runtimeInput.cwd,
                env: {
                  T3_ACP_SESSION_LIFECYCLE: "1",
                  ...(ordinal === 1 ? { T3_ACP_HANG_PROMPT_FOREVER: "1" } : {}),
                },
              },
              authMethodId: "test",
            }).pipe(
              Layer.provide(
                Layer.succeed(ChildProcessSpawner.ChildProcessSpawner, childProcessSpawner),
              ),
              Layer.provide(NodeCrypto.layer),
            ),
          );
          const runtime = yield* Effect.service(AcpSessionRuntime.AcpSessionRuntime).pipe(
            Effect.provide(context),
          );
          natives.push(runtime);
          return runtime;
        }),
    },
    selfInvocation: yield* resolveSelfInvocation(),
  });

  const threadId = ThreadId.make("thread-acp-command-inactivity");
  const runtimePolicy = ProviderAdapter.ProviderAdapterV2RuntimePolicy.make({
    runtimeMode: "full-access",
    interactionMode: "default",
    cwd: process.cwd(),
  });
  const modelSelection = { instanceId, model: "default" } as const;
  const session = yield* adapter.openSession({
    threadId,
    providerSessionId: ProviderSessionId.make("provider-session-acp-command-inactivity"),
    modelSelection,
    runtimePolicy,
  });
  const providerThread = yield* session.ensureThread({ threadId, modelSelection, runtimePolicy });

  const startTurn = (turnOrdinal: number) =>
    DateTime.now.pipe(
      Effect.flatMap((now) =>
        session.startTurn(
          makeTurnInput({
            threadId,
            providerThread,
            instanceId,
            runtimePolicy,
            now,
            ordinal: turnOrdinal,
          }),
        ),
      ),
    );

  return {
    natives,
    startTurn,
    emitRunningTool: (
      update: Extract<EffectAcpSchema.SessionUpdate, { sessionUpdate: "tool_call_update" }>,
    ) =>
      Effect.gen(function* () {
        yield* natives.at(-1)!.request("_test/emit-update", {
          sessionId: "mock-session-1",
          update,
        });
        yield* natives.at(-1)!.drainEvents;
      }),
    nextTurnRejected: (turnOrdinal: number) =>
      startTurn(turnOrdinal).pipe(
        Effect.flip,
        Effect.map((): boolean => true),
        Effect.catchCause(() => Effect.succeed(false)),
      ),
    terminals: (count: number) =>
      session.events.pipe(
        Stream.filter((event) => event.type === "turn.terminal"),
        Stream.take(count),
        Stream.runCollect,
        Effect.map((events) =>
          Array.from(events, (event) => {
            if (event.type !== "turn.terminal") throw new Error("Expected a turn terminal");
            return event;
          }),
        ),
      ),
  };
});

describe("ACP prompt inactivity with silent command holds", () => {
  it.effect(
    "waits through postSettleCommandHold.timeout, then retires and completes when the reply finished",
    () =>
      Effect.gen(function* () {
        const harness = yield* makeHarness({ outcome: "completed" });
        yield* harness.startTurn(1);
        yield* harness.emitRunningTool({
          sessionUpdate: "tool_call_update",
          toolCallId: "call_cmd_1",
          title: "Ran command",
          kind: "execute",
          status: "in_progress",
          rawInput: { CommandLine: "echo hi" },
        });

        // Still running at the 15-minute prompt inactivity mark: commands get the 30-minute hold.
        yield* TestClock.adjust("15 minutes");
        assert.isTrue(yield* harness.nextTurnRejected(2));

        // Still running just before the 30-minute command hold expires.
        yield* TestClock.adjust(Duration.millis(15 * 60_000 - 1));
        assert.isTrue(yield* harness.nextTurnRejected(2));

        // At 30 minutes of total silence, the hung prompt retires, completes, and restarts for turn 2.
        yield* TestClock.adjust("1 millis");
        yield* harness.startTurn(2);
        const [retired, next] = yield* harness.terminals(2);
        assert.equal(retired?.status, "completed");
        assert.equal(next?.status, "completed");
        assert.lengthOf(harness.natives, 2);
      }).pipe(Effect.provide(layerTest)),
  );

  it.effect("keeps non-command running tools (such as schedules) paused past 30 minutes", () =>
    Effect.gen(function* () {
      const harness = yield* makeHarness({ outcome: "completed" });
      yield* harness.startTurn(1);
      yield* harness.emitRunningTool({
        sessionUpdate: "tool_call_update",
        toolCallId: "call_schedule_1",
        title: "Run schedule",
        kind: "other",
        status: "in_progress",
      });

      yield* TestClock.adjust("45 minutes");
      assert.isTrue(yield* harness.nextTurnRejected(2));
    }).pipe(Effect.provide(layerTest)),
  );
});
