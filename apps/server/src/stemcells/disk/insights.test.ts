import { describe, expect, it } from "vite-plus/test";

import { parseLocalSnapshots, parseSimulatorRuntimes } from "./insights.ts";
import { diskReport } from "./report.ts";
import { diskMap, type DiskWalk } from "./walk.ts";

describe("disk host insights", () => {
  it("parses APFS local snapshots from tmutil output", () => {
    const parsed = parseLocalSnapshots(`Snapshots for volume group containing disk /:
com.apple.os.update-AAA111
com.apple.TimeMachine.2026-10-01-120000.local
`);
    expect(parsed).toEqual({
      count: 2,
      names: ["com.apple.os.update-AAA111", "com.apple.TimeMachine.2026-10-01-120000.local"],
    });
  });

  it("parses deletable simulator runtimes with owner delete commands", () => {
    const runtimes = parseSimulatorRuntimes(
      JSON.stringify({
        A: {
          identifier: "RUNTIME-A",
          deletable: true,
          sizeBytes: 8_300_000_000,
          platformIdentifier: "com.apple.platform.iphonesimulator",
          version: "26.0",
          build: "23A100",
          lastUsedAt: "2026-09-15T10:00:00Z",
          path: "/System/Library/AssetsV2/runtime-a",
        },
        B: {
          identifier: "RUNTIME-B",
          deletable: false,
          sizeBytes: 5_000_000_000,
          platformIdentifier: "com.apple.platform.iphonesimulator",
        },
      }),
    );
    expect(runtimes).toHaveLength(1);
    expect(runtimes[0]).toMatchObject({
      id: "RUNTIME-A",
      name: "iOS 26.0 (23A100) runtime",
      bytes: 8_300_000_000,
      command: "xcrun simctl runtime delete RUNTIME-A",
    });
  });

  it("merges simulator runtimes, snapshots, and worktree Cell states into the map and report", () => {
    const walk: DiskWalk = {
      kinds: new Map([["code", 5_000_000_000]]),
      items: new Map([["code\u0000/worktrees/wt-1", 5_000_000_000]]),
      findings: new Map([
        [
          "worktrees\u0000/worktrees/wt-1",
          { kind: "worktrees", path: "/worktrees/wt-1", bytes: 5_000_000_000 },
        ],
      ]),
      unreadable: [],
      counted: 5_000_000_000,
      partial: false,
    };
    const map = diskMap(
      walk,
      { total: 500_000_000_000, free: 20_000_000_000 },
      {
        measuredAt: Date.parse("2026-10-01T09:00:00.000Z"),
        snapshots: { count: 2, names: ["com.apple.os.update-1", "com.apple.os.update-2"] },
        runtimes: [
          {
            id: "RT-1",
            name: "iOS 26.0 runtime",
            bytes: 8_000_000_000,
            lastUsedAt: "2026-08-01T00:00:00Z",
            path: "/Library/Developer/CoreSimulator/Images/rt1",
            command: "xcrun simctl runtime delete RT-1",
          },
        ],
        worktreeStatus: new Map([["/worktrees/wt-1", "settled"]]),
      },
    );
    expect(map.snapshots?.count).toBe(2);
    expect(map.findings.map((finding) => finding.kind)).toEqual(["simulatorRuntimes", "worktrees"]);
    expect(map.findings[1]?.paths[0]?.status).toBe("settled");

    const report = diskReport(map, "this Mac");
    expect(report).toContain("Local snapshots: 2");
    expect(report).toContain("Simulator runtimes: 8 GB (1 runtime)");
    expect(report).toContain("xcrun simctl runtime delete RT-1");
    expect(report).toContain("asleep Cell's worktree");
  });
});
