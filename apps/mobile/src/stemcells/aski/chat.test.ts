import { afterEach, describe, expect, it } from "vite-plus/test";

import { allAskiChatIds, askiChatsOf, noteServerAski, resetServerAski } from "./chat";

const chat = (id: string, patch: Record<string, unknown> = {}) =>
  ({
    id,
    environmentId: "mac",
    providerInstanceId: "aski",
    lineage: { parentThreadId: null, relationshipToParent: null, rootThreadId: id },
    pinnedAt: null,
    createdAt: "2026-10-01T00:00:00.000Z",
    deletedAt: null,
    ...patch,
  }) as Parameters<typeof askiChatsOf>[0][number];

afterEach(() => {
  resetServerAski();
});

describe("Aski's own chat", () => {
  it("is the pinned top-level chat on Aski's instance, else the first made, one a machine", () => {
    const first = chat("first");
    const later = chat("later", { createdAt: "2026-10-02T00:00:00.000Z" });
    expect([...askiChatsOf([later, first])]).toEqual(["first"]);
    const pinned = chat("pinned", {
      createdAt: "2026-10-03T00:00:00.000Z",
      pinnedAt: "2026-10-04T00:00:00.000Z",
    });
    expect([...askiChatsOf([first, later, pinned])]).toEqual(["pinned"]);
    const otherMac = chat("other", { environmentId: "mini" });
    expect(askiChatsOf([first, otherMac])).toEqual(new Set(["first", "other"]));
  });

  it("leaves a Cell on Aski's instance, a Subcell and another provider's chat as Cells", () => {
    const child = chat("child", {
      createdAt: "2026-09-01T00:00:00.000Z",
      lineage: { parentThreadId: "first", relationshipToParent: "subagent", rootThreadId: "first" },
    } as never);
    const codex = chat("codex", {
      providerInstanceId: "codex",
      createdAt: "2026-09-01T00:00:00.000Z",
    });
    expect([...askiChatsOf([chat("first"), child, codex])]).toEqual(["first"]);
  });

  it("follows the server-reported Aski thread id even when its provider changed to Antigravity", () => {
    const neonAski = chat("neon-aski", {
      providerInstanceId: "antigravity",
      pinnedAt: "2026-10-04T00:00:00.000Z",
    });
    const oldAski = chat("old-aski", { providerInstanceId: "aski" });
    noteServerAski("mac", "neon-aski", ["old-aski"]);
    expect([...askiChatsOf([oldAski, neonAski])]).toEqual(["neon-aski"]);
    expect(allAskiChatIds([oldAski, neonAski])).toEqual(new Set(["neon-aski", "old-aski"]));
  });

  it("recovers a pinned unsettled scratch-project thread on an older server before askiThreadId arrives", () => {
    const switchedAski = chat("switched", {
      projectId: "scratch",
      providerInstanceId: "antigravity",
      pinnedAt: "2026-10-04T00:00:00.000Z",
      settledOverride: null,
    });
    const cell = chat("cell", {
      projectId: "repo-1",
      providerInstanceId: "antigravity",
      pinnedAt: "2026-10-01T00:00:00.000Z",
      settledOverride: null,
    });
    const scratch = new Set(["mac:scratch"]);
    expect([...askiChatsOf([cell, switchedAski], scratch)]).toEqual(["switched"]);
  });

  it("ignores a settled unpinned server-reported Aski thread for active selection while keeping it excluded from Cell lists", () => {
    const settledAski = chat("settled-aski", {
      providerInstanceId: "claudeAgent",
      pinnedAt: null,
      settledOverride: "settled",
    });
    noteServerAski("mac", "settled-aski", ["older-aski"]);
    expect([...askiChatsOf([settledAski])]).toEqual([]);
    expect(allAskiChatIds([settledAski])).toEqual(new Set(["settled-aski", "older-aski"]));
  });
});
