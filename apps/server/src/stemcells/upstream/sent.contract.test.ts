// oxlint-disable effecttsgo/node-builtin-import -- reads the repository's source on disk.
/**
 * Usage › Devices relies on upstream twice. Its projection keeps each message's `createdBy` and
 * `creationSource`, which say who sent it and from which app; and its socket reads the client's
 * own account of its device into the props it hands `client.turn.requested`, where our seam
 * takes them. A failure after a sync means messages would be counted wrong, or not at all.
 */
import { assert, it } from "@effect/vitest";
import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import {
  CommandId,
  EventId,
  MessageId,
  type OrchestrationV2AppThread,
  type OrchestrationV2Command,
  ProjectId,
  ProviderInstanceId,
  ThreadId,
  type ModelSelection,
} from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as NodeFS from "node:fs";
import * as NodeURL from "node:url";

import * as ProjectionStore from "../../orchestration-v2/ProjectionStore.ts";
import * as SqlitePersistence from "../../persistence/Sqlite.ts";
import { listen, type HeardMessage } from "../devices/heard.ts";
import { heard, launched, readEarlierMessages } from "./sent.ts";

const layerTest = ProjectionStore.layer.pipe(
  Layer.provide(NodeCrypto.layerDigest),
  Layer.provideMerge(SqlitePersistence.layerMemory),
);
const AT = DateTime.makeUnsafe("2026-11-20T09:00:00.000Z");
const later = (minutes: number) => DateTime.add(AT, { minutes });

const thread: OrchestrationV2AppThread = {
  createdBy: "user",
  creationSource: "web",
  id: ThreadId.make("thread-a"),
  projectId: ProjectId.make("project"),
  title: "a",
  providerInstanceId: ProviderInstanceId.make("work"),
  modelSelection: {
    instanceId: ProviderInstanceId.make("work"),
    model: "claude-opus-5-5",
  } as ModelSelection,
  runtimeMode: "full-access",
  interactionMode: "default",
  branch: null,
  worktreePath: null,
  activeProviderThreadId: null,
  lineage: {
    parentThreadId: null,
    relationshipToParent: null,
    rootThreadId: ThreadId.make("thread-a"),
  },
  forkedFrom: null,
  createdAt: AT,
  updatedAt: AT,
  archivedAt: null,
  settledOverride: null,
  settledAt: null,
  lastVisitedAt: null,
  deletedAt: null,
};

const message = (
  id: string,
  minute: number,
  marks: {
    createdBy: "user" | "agent";
    creationSource: OrchestrationV2AppThread["creationSource"];
  } & {
    senderThreadId?: ThreadId;
  },
) =>
  Effect.gen(function* () {
    const store = yield* ProjectionStore.ProjectionStoreV2;
    yield* store.apply({
      id: EventId.make(`event:${id}`),
      type: "message.updated",
      threadId: thread.id,
      occurredAt: later(minute),
      payload: {
        ...marks,
        id: MessageId.make(id),
        threadId: thread.id,
        runId: null,
        nodeId: null,
        role: "user",
        text: "words never read",
        attachments: [],
        streaming: false,
        createdAt: later(minute),
        updatedAt: later(minute),
      },
    });
  });

it.layer(layerTest)("upstream's messages, as Devices reads them", (it) => {
  it.effect(
    "reads the person's messages from the Mac and the phone before a time, and nothing else",
    () =>
      Effect.gen(function* () {
        const store = yield* ProjectionStore.ProjectionStoreV2;
        yield* store.apply({
          id: EventId.make("event:thread"),
          type: "thread.created",
          threadId: thread.id,
          occurredAt: AT,
          payload: thread,
        });
        yield* message("from-mac", 1, { createdBy: "user", creationSource: "web" });
        yield* message("from-phone", 2, { createdBy: "user", creationSource: "mobile" });
        yield* message("imported", 3, { createdBy: "user", creationSource: "server" });
        yield* message("cell-mail", 4, {
          createdBy: "agent",
          creationSource: "mcp",
          senderThreadId: ThreadId.make("thread-b"),
        });
        yield* message("too-late", 60, { createdBy: "user", creationSource: "mobile" });
        const read = yield* readEarlierMessages([thread.id], DateTime.formatIso(later(30)));
        assert.deepStrictEqual(read.map((each) => [each.messageId, each.kind]).sort(), [
          ["from-mac", "computer"],
          ["from-phone", "mobile"],
        ]);
      }),
  );
});

it.effect("hears a message dispatched from a client with the device its socket named", () =>
  Effect.gen(function* () {
    const got: HeardMessage[] = [];
    const stop = listen((each) => got.push(each));
    const dispatch = {
      type: "message.dispatch",
      commandId: CommandId.make("command"),
      threadId: ThreadId.make("thread-a"),
      messageId: MessageId.make("message"),
      text: "hello",
      attachments: [],
    } as unknown as OrchestrationV2Command;
    yield* heard(dispatch, { surface: "mobile", clientOs: "iOS", deviceModel: "Phone A" });
    yield* heard({ ...dispatch, scheduledTaskId: "task" } as OrchestrationV2Command, {
      surface: "mobile",
    });
    // A launch's first message, and a launch with none.
    yield* launched(
      { commandId: "launch", initialMessage: {} },
      { threadId: "thread-b" },
      { surface: "desktop", clientOs: "macOS" },
    );
    yield* launched({ commandId: "bare" }, { threadId: "thread-c" }, { surface: "desktop" });
    stop();
    assert.deepStrictEqual(
      got.map((each) => [each.messageId, each.threadId, each.device]),
      [
        ["message", "thread-a", "Phone A"],
        ["launch", "thread-b", "Mac"],
      ],
    );
  }),
);

it("ws.ts hands each accepted message and the socket's device props to the seam", () => {
  const ws = NodeFS.readFileSync(
    NodeURL.fileURLToPath(new URL("../../ws.ts", import.meta.url)),
    "utf8",
  );
  // The props the socket reads from the client: the names `deviceOf` takes.
  const props = ws.slice(ws.indexOf("function readClientAnalyticsProps"));
  for (const name of [
    "{ surface }",
    "clientOs: os",
    "clientDeviceType: deviceType",
    "deviceModel,",
  ]) {
    assert.include(props.slice(0, props.indexOf("\n}\n")), name);
  }
  // Called where upstream records a turn a client asked for, only for a command not replayed.
  const record = ws.slice(ws.indexOf("const recordClientCommandAnalytics"));
  assert.include(record.slice(0, record.indexOf("};")), "Stemcells.heard(command, originProps)");
  assert.match(ws, /result\.replayed \? Effect\.void : recordClientCommandAnalytics\(command\)/);
  // And where it records a launch's first turn, only for a launch that isn't a retry.
  const launch = ws.slice(ws.indexOf("result.resumed"));
  assert.include(
    launch.slice(0, launch.indexOf('"client.turn.requested"')),
    "Stemcells.launched(input, result, originProps)",
  );
});
