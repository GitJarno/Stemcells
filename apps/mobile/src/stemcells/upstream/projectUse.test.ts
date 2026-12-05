import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { EnvironmentId, ProjectId, ProviderInstanceId, ThreadId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import { makeThreadShellFixture } from "../../test-fixtures";
import { ASKI_INSTANCE } from "../aski/chat";
import { projectSignalOf } from "./projectUse";

const NOW = Date.parse("2026-12-03T12:00:00.000Z");
const MINUTE = 60_000;
const ago = (minutes: number) => new Date(NOW - minutes * MINUTE).toISOString();

const environmentId = EnvironmentId.make("machine");
const website = { environmentId, projectId: ProjectId.make("website") };
const shop = { environmentId, projectId: ProjectId.make("shop") };

/** A Cell of `project`'s that the person last wrote to `minutes` ago, as T3's shells carry it. */
function cell(
  id: string,
  minutes: number,
  overrides: Partial<EnvironmentThreadShell> = {},
  project = website,
): EnvironmentThreadShell {
  return makeThreadShellFixture({
    id: ThreadId.make(id),
    environmentId: project.environmentId,
    projectId: project.projectId,
    latestUserAuthoredMessageAt: ago(minutes),
    ...overrides,
  });
}

describe("a project's row in the phone's new chat list", () => {
  it("counts its active Cells and says when the person last wrote to one", () => {
    const shells = [
      cell("awake", 90),
      cell("asleep", 30, { settledOverride: "settled", settledAt: ago(20) }),
      cell("snoozed", 200, { snoozedAt: ago(100), snoozedUntil: ago(-60) }),
      // Its alarm went: it's awake again.
      cell("woke", 300, { snoozedAt: ago(400), snoozedUntil: ago(10) }),
      cell("archived", 5, { archivedAt: ago(4) }),
      cell("subcell", 1, {
        lineage: {
          rootThreadId: ThreadId.make("awake"),
          parentThreadId: ThreadId.make("awake"),
          relationshipToParent: "subagent",
        },
      }),
      cell("aski", 2, { providerInstanceId: ProviderInstanceId.make(ASKI_INSTANCE) }),
      cell("elsewhere", 3, {}, shop),
    ];
    expect(projectSignalOf(shells, [website], NOW)).toBe("2 active · 30m");
  });

  it("says nothing of a project never used", () => {
    expect(projectSignalOf([cell("elsewhere", 3, {}, shop)], [website], NOW)).toBeNull();
  });

  it("reads a group's projects as one", () => {
    const shells = [cell("site", 120), cell("store", 61, {}, shop)];
    expect(projectSignalOf(shells, [website, shop], NOW)).toBe("2 active · 1h");
  });

  it("says the time as the phone's Cell rows do", () => {
    const signal = (minutes: number) =>
      projectSignalOf([cell("only", minutes, { settledOverride: "settled" })], [website], NOW);
    expect([signal(0), signal(59), signal(60), signal(24 * 60)]).toEqual([
      "<1m",
      "59m",
      "1h",
      "1d",
    ]);
  });
});
