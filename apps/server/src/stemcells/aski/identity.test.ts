import { afterEach, describe, expect, it } from "vite-plus/test";

import {
  adoptAskiState,
  currentAskiThreadId,
  EMPTY_ASKI_STATE,
  isCurrentAskiThread,
  isKnownAskiThread,
  resetAskiState,
  setAskiState,
  withFreshAskiThread,
  type AdoptionShell,
} from "./identity.ts";

const shell = (overrides: Partial<AdoptionShell> & { id: string }): AdoptionShell => ({
  projectId: "proj-1",
  providerInstanceId: "claudeAgent",
  parentThreadId: null,
  deleted: false,
  archived: false,
  settled: false,
  pinned: false,
  createdAtMs: 1_000,
  ...overrides,
});

afterEach(() => {
  resetAskiState();
});

describe("Aski server thread identity", () => {
  it("keeps the recorded Aski thread even after its model/provider changes to Antigravity", () => {
    const shells = [
      shell({
        id: "aski-1",
        projectId: "scratch",
        providerInstanceId: "antigravity",
        pinned: true,
      }),
      shell({ id: "cell-1", providerInstanceId: "claudeAgent" }),
    ];
    const result = adoptAskiState(shells, { v: 1, threadId: "aski-1", past: [] }, "scratch");
    expect(result.changed).toBe(false);
    expect(result.state.threadId).toBe("aski-1");
  });

  it("adopts a pinned unsettled scratch-project thread when an Aski chat was already switched off the legacy instance", () => {
    const shells = [
      shell({
        id: "old-aski",
        projectId: "scratch",
        providerInstanceId: "aski",
        settled: true,
        pinned: false,
        createdAtMs: 100,
      }),
      shell({
        id: "switched-aski",
        projectId: "scratch",
        providerInstanceId: "antigravity",
        settled: false,
        pinned: true,
        createdAtMs: 200,
      }),
      shell({ id: "cell-1", projectId: "repo-1", pinned: true, createdAtMs: 50 }),
    ];
    const result = adoptAskiState(shells, EMPTY_ASKI_STATE, "scratch");
    expect(result.changed).toBe(true);
    expect(result.state).toEqual({
      v: 1,
      threadId: "switched-aski",
      past: ["old-aski"],
    });
  });

  it("prefers an active legacy aski-instance thread over scratch fallback when present", () => {
    const shells = [
      shell({
        id: "legacy-aski",
        projectId: "scratch",
        providerInstanceId: "aski",
        settled: false,
        pinned: true,
        createdAtMs: 100,
      }),
      shell({
        id: "other-pinned",
        projectId: "scratch",
        providerInstanceId: "antigravity",
        settled: false,
        pinned: true,
        createdAtMs: 200,
      }),
    ];
    const result = adoptAskiState(shells, EMPTY_ASKI_STATE, "scratch");
    expect(result.state.threadId).toBe("legacy-aski");
  });

  it("does not resurrect settled legacy aski threads and retires a settled persisted thread to past", () => {
    const settledLegacy = [
      shell({
        id: "old-aski-oct",
        projectId: "repo-1",
        providerInstanceId: "aski",
        settled: true,
        pinned: false,
        createdAtMs: 100,
      }),
      shell({
        id: "older-aski",
        projectId: "scratch",
        providerInstanceId: "aski",
        settled: true,
        pinned: false,
        createdAtMs: 200,
      }),
    ];
    const fromEmpty = adoptAskiState(settledLegacy, EMPTY_ASKI_STATE, "scratch");
    expect(fromEmpty.changed).toBe(true);
    expect(fromEmpty.state.threadId).toBeNull();
    expect(new Set(fromEmpty.state.past)).toEqual(new Set(["old-aski-oct", "older-aski"]));

    const fromPersisted = adoptAskiState(
      settledLegacy,
      { v: 1, threadId: "old-aski-oct", past: ["older-aski"] },
      "scratch",
    );
    expect(fromPersisted.changed).toBe(true);
    expect(fromPersisted.state.threadId).toBeNull();
    expect(new Set(fromPersisted.state.past)).toEqual(new Set(["old-aski-oct", "older-aski"]));
  });

  it("moves the previous Aski thread into past when starting a fresh Aski", () => {
    const first = withFreshAskiThread(EMPTY_ASKI_STATE, "aski-1");
    const second = withFreshAskiThread(first, "aski-2");
    setAskiState(second);
    expect(currentAskiThreadId()).toBe("aski-2");
    expect(isCurrentAskiThread("aski-2")).toBe(true);
    expect(isCurrentAskiThread("aski-1")).toBe(false);
    expect(isKnownAskiThread("aski-1")).toBe(true);
    expect(isKnownAskiThread("aski-2")).toBe(true);
    expect(isKnownAskiThread("cell-1")).toBe(false);
  });
});
