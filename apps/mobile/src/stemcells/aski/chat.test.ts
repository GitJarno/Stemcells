import { afterEach, describe, expect, it } from "vite-plus/test";

import {
  allAskiChatIds,
  askiChatsOf,
  askiByMachine,
  ensureTarget,
  noteServerAski,
  resetServerAski,
} from "./chat";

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

  it("uses legacy recovery only on machines that have not reported an Aski id", () => {
    const pinned = chat("ordinary", {
      projectId: "scratch",
      providerInstanceId: "codex",
      pinnedAt: "2026-10-04T00:00:00.000Z",
    });
    const legacy = chat("legacy", { environmentId: "mini" });
    const scratch = new Set(["mac:scratch"]);
    const shells = [pinned, legacy];
    expect(askiChatsOf(shells, scratch)).toEqual(new Set(["ordinary", "legacy"]));
    expect(askiChatsOf([...shells, chat("original")], scratch)).toEqual(
      new Set(["original", "legacy"]),
    );

    noteServerAski("mac", null);
    expect(allAskiChatIds(shells, scratch)).toEqual(new Set(["legacy"]));
    noteServerAski("mac", "arriving", ["retired"]);
    const delayed = [...shells, chat("retired")];
    expect(askiChatsOf(delayed, scratch)).toEqual(new Set(["legacy"]));
    expect(allAskiChatIds(delayed, scratch)).toEqual(new Set(["legacy", "arriving", "retired"]));
    noteServerAski("mac", "arriving");
    expect(allAskiChatIds(delayed, scratch)).toEqual(new Set(["legacy", "arriving", "retired"]));
  });

  it("does not route a Cell to a different machine's Aski when thread ids coincide", () => {
    const cell = chat("shared", { environmentId: "one", providerInstanceId: "codex" });
    const aski = chat("shared", { environmentId: "two", providerInstanceId: "codex" });
    const shells = [cell, aski];
    noteServerAski("one", null);
    noteServerAski("two", "shared");
    expect(askiByMachine(shells).get("one")).toBeUndefined();
    expect(askiByMachine(shells).get("two")).toBe(aski);
  });

  it("waits for the Cell's own machine to reconnect even when another is ready", () => {
    const mac = {
      environmentId: "mac",
      isEnabled: true,
      isRelayManaged: false,
      connectionState: "connected",
    };
    const mini = { ...mac, environmentId: "mini" };
    const reconnecting = { ...mac, connectionState: "reconnecting" };
    expect(ensureTarget(null, [reconnecting, mini])).toBe("mini");
    expect(ensureTarget("mac", [mini, reconnecting])).toBeNull();
    expect(ensureTarget("mac", [mini, mac])).toBe("mac");
    expect(ensureTarget("mac", [{ ...mac, isRelayManaged: true }])).toBeNull();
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
