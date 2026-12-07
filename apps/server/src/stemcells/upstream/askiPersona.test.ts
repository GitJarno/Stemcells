import { it } from "@effect/vitest";
import {
  type OrchestrationV2ThreadShell,
  ProjectId,
  ProviderInstanceId,
  ThreadId,
} from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import { afterEach, describe, expect } from "vite-plus/test";

import { ASKI_PERSONA } from "../../../../../stemcells/aski/persona.ts";
import { resetAskiState, setAskiState } from "../aski/identity.ts";
import * as OnTheWire from "../peers/onTheWire.ts";
import * as Peers from "./peers.ts";

const projectId = ProjectId.make("project:scratch");
const askiId = ThreadId.make("thread:aski-neon");

const makeShell = (activeProviderThreadId: string | null): OrchestrationV2ThreadShell =>
  ({
    id: askiId,
    projectId,
    title: "Aski",
    branch: null,
    status: "idle",
    providerInstanceId: ProviderInstanceId.make("antigravity"),
    activeProviderThreadId,
    lineage: { parentThreadId: null, relationshipToParent: null, rootThreadId: askiId },
    archivedAt: null,
    deletedAt: null,
    updatedAt: DateTime.makeUnsafe("2026-12-07T10:00:00.000Z"),
    latestRunStartedAt: null,
    latestRunCompletedAt: null,
    latestUserMessageAt: null,
  }) as unknown as OrchestrationV2ThreadShell;

afterEach(() => {
  resetAskiState();
});

describe("provider-agnostic Aski persona injection", () => {
  it.effect(
    "injects Aski's persona once per provider session on any provider, and re-injects on provider switch or /compact",
    () =>
      Effect.gen(function* () {
        setAskiState({ v: 1, threadId: askiId, past: [] });
        let activeProviderThreadId: string | null = "provider-thread:claude:1";
        const store = {
          getThreadShell: () => Effect.succeed(makeShell(activeProviderThreadId)),
          getShellSnapshot: () => Effect.succeed({ threads: [], archivedThreads: [] } as never),
        };
        const projects = { listShells: () => Effect.succeed([]) };
        const run = (text: string) =>
          Peers.text(store, projects, askiId, {
            text,
            createdBy: "user",
            creationSource: "web",
          }).pipe(Effect.provide(OnTheWire.layer));

        // First turn on Claude gets Aski's persona and no single-repo roster note.
        const first = yield* run("How are things?");
        expect(first).toContain(ASKI_PERSONA);
        expect(first).toContain("User message:\nHow are things?");
        expect(first).not.toContain("No other Cell is at work in this repository.");

        // Second turn on the same provider thread does not repeat the persona.
        const second = yield* run("Any updates?");
        expect(second).toBe("Any updates?");

        // Switching providers (Claude -> Antigravity/Neon) starts a new provider thread -> persona re-injected.
        activeProviderThreadId = "provider-thread:antigravity:2";
        const afterSwitch = yield* run("Still Aski on Neon?");
        expect(afterSwitch).toContain(ASKI_PERSONA);
        expect(afterSwitch).toContain("User message:\nStill Aski on Neon?");

        // /compact stays untouched at the start and clears the persona memory for the next turn.
        const compact = yield* run("/compact");
        expect(compact).toBe("/compact");
        const afterCompact = yield* run("Back from compact");
        expect(afterCompact).toContain(ASKI_PERSONA);
        expect(afterCompact).toContain("User message:\nBack from compact");
      }),
  );
});
