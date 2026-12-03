import {
  CommandId,
  EnvironmentId,
  MessageId,
  ProjectId,
  ProviderInstanceId,
  ThreadId,
} from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  pendingThreadCreationShell,
  selectThreadCreationDetail,
} from "../../state/pending-thread-creation";
import type { QueuedThreadMessage } from "../../state/thread-outbox-model";
import { launchOf } from "../chat/header";

/**
 * Contract: a new chat's header (`useChatShell` in `cells.ts`) heads it from the message upstream
 * draws the chat from until the server has it, and the shell upstream makes of that message.
 */

const first: QueuedThreadMessage = {
  environmentId: EnvironmentId.make("env"),
  threadId: ThreadId.make("chat"),
  messageId: MessageId.make("message"),
  commandId: CommandId.make("command"),
  text: "Add a dark mode toggle",
  attachments: [],
  modelSelection: { instanceId: ProviderInstanceId.make("codex"), model: "model" },
  creation: {
    projectId: ProjectId.make("project"),
    workspaceMode: "local",
    branch: "main",
    worktreePath: null,
  },
  createdAt: "2026-12-03T12:00:00.000Z",
};

describe("the message a new chat is drawn from", () => {
  it.each([
    ["queued", { "env:chat": [first] }, {}],
    ["delivered", {}, { "env:chat": { kind: "delivered" as const, message: first } }],
  ])("is the one upstream's chat screen draws while it is %s", (_, queued, outcomes) => {
    const upstream = selectThreadCreationDetail({
      threadRef: null,
      threadKey: "env:chat",
      queuedMessagesByThreadKey: queued,
      outcomes,
    });
    expect(launchOf("chat", queued, outcomes)).toBe(upstream.pendingCreation?.message);
  });

  it("gives the chat's own shell, named by its thread", () => {
    expect(pendingThreadCreationShell(first)).toMatchObject({
      id: first.threadId,
      environmentId: first.environmentId,
      projectId: first.creation?.projectId,
    });
  });
});
