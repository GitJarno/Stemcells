// Settings › Disk in a real browser: fleet summary across machines, local snapshots note,
// expandable findings with Cell worktree statuses, and focused category cleanup.
import "../upstream/appStyles";

import { describe, expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import type { EnvironmentId } from "../upstream/disk";
import { render } from "../upstream/testRender";
import { DiskSettingsPanel } from "./DiskSettings";

const state = vi.hoisted(() => ({
  opened: [] as string[],
  posted: [] as Array<{ readonly pathname: string; readonly body: unknown }>,
}));

vi.mock("../upstream/disk", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../upstream/disk")>();
  return {
    ...actual,
    useDiskMachines: () => [
      {
        environmentId: "env-a" as EnvironmentId,
        label: "Laptop",
        primary: true,
        connected: true,
      },
      {
        environmentId: "env-b" as EnvironmentId,
        label: "Build Box",
        primary: false,
        connected: true,
      },
    ],
    usePrimaryEnvironmentId: () => "env-a" as EnvironmentId,
    useMachineDisk: () => ({ free: 14e9, total: 500e9, warnBelow: 20e9 }),
    useOpenDiskCell: () => async (text: string) => {
      state.opened.push(text);
      return true;
    },
    useNowMinuteMs: () => Date.parse("2026-10-01T09:05:00.000Z"),
    useTheme: () => ({
      resolvedTheme: "dark" as const,
      theme: "dark",
      themeHalves: null,
    }),
  };
});

vi.mock("../upstream/machines", () => ({
  callMachine: async (environmentId: string, pathname: string, body?: unknown) => {
    if (pathname.endsWith("/auto-prepare")) {
      state.posted.push({ pathname, body });
      return { ok: true, status: 200, body };
    }
    if (pathname.endsWith("/drives")) {
      const drives =
        environmentId === "env-a"
          ? [
              {
                id: "startup",
                name: "Internal SSD",
                role: "startup",
                total: 500e9,
                free: 14e9,
                detail: "APFS",
                lookInside: true,
                canLookInside: false,
              },
              {
                id: "drive-ext",
                name: "Archive SSD",
                role: "external",
                total: 1e12,
                free: 600e9,
                detail: "USB · APFS",
                lookInside: false,
                canLookInside: true,
              },
            ]
          : [
              {
                id: "startup",
                name: "Root",
                role: "startup",
                total: 2e12,
                free: 800e9,
                detail: null,
                lookInside: true,
                canLookInside: false,
              },
            ];
      return { ok: true, status: 200, body: { drives, warnBelow: 20e9 } };
    }
    if (pathname.endsWith("/moves")) {
      return { ok: true, status: 200, body: { places: [], job: null, last: null } };
    }
    return {
      ok: true,
      status: 200,
      body: {
        volume: { total: 500e9, free: 14e9, used: 486e9, warnBelow: 20e9 },
        scanning: false,
        counted: 120e9,
        map: {
          measuredAt: Date.parse("2026-10-01T09:00:00.000Z"),
          partial: false,
          measured: 120e9,
          snapshots: {
            count: 3,
            names: ["com.apple.os.update-1", "com.apple.os.update-2", "com.apple.os.update-3"],
          },
          buckets: [
            {
              kind: "tools",
              title: "Developer tools",
              bytes: 40e9,
              items: [{ path: "/Library/rt", name: "iOS 26.0 runtime", bytes: 8.3e9 }],
            },
            {
              kind: "code",
              title: "Code",
              bytes: 30e9,
              items: [{ path: "/work/wt-1", name: "wt-1", bytes: 6e9 }],
            },
            { kind: "system", title: "macOS & other", bytes: 416e9, items: [] },
            { kind: "free", title: "Free", bytes: 14e9, items: [] },
          ],
          findings: [
            {
              kind: "simulatorRuntimes",
              title: "Simulator runtimes",
              note: "Xcode downloads them again if needed",
              risk: "medium",
              bytes: 8.3e9,
              countLabel: "1 runtime",
              paths: [
                {
                  path: "/Library/rt",
                  name: "iOS 26.0 runtime",
                  bytes: 8.3e9,
                  detail: "Last used 2026-08-01",
                },
              ],
            },
            {
              kind: "worktrees",
              title: "Worktrees",
              note: "May hold work that isn’t merged yet",
              risk: "medium",
              bytes: 6e9,
              countLabel: "1 worktree",
              paths: [
                {
                  path: "/work/wt-1",
                  name: "wt-1",
                  bytes: 6e9,
                  status: "settled",
                },
              ],
            },
          ],
          unreadable: [],
        },
      },
    };
  },
}));

describe("Settings › Disk", () => {
  it("shows fleet totals, snapshots, expandable findings, and focused review", async () => {
    state.opened = [];
    state.posted = [];
    await using screen = await render(<DiskSettingsPanel />);

    await expect.element(screen.getByText("Across 2 machines · 3 drives")).toBeVisible();
    await expect
      .element(
        screen.getByText(
          "3 macOS local snapshots may hold recently deleted space until macOS reclaims it.",
        ),
      )
      .toBeVisible();
    await expect.element(screen.getByText("Up to 14 GB reclaimable")).toBeVisible();

    await userEvent.click(screen.getByRole("button", { name: /Worktrees/ }));
    await expect.element(screen.getByText("wt-1")).toBeVisible();
    await expect.element(screen.getByText("Asleep")).toBeVisible();

    const reviewButtons = screen.getByRole("button", { name: "Review" });
    await userEvent.click(reviewButtons.first());
    await vi.waitFor(() =>
      expect(state.opened[0]).toContain("Focus first on freeing space from Simulator runtimes"),
    );

    const autoSwitch = screen.getByRole("switch", { name: "Prepare cleanup automatically" });
    await expect.element(autoSwitch).toBeVisible();
    await expect.element(autoSwitch).not.toBeChecked();
    await userEvent.click(autoSwitch);
    await expect.element(autoSwitch).toBeChecked();
    await vi.waitFor(() =>
      expect(state.posted).toEqual([
        { pathname: "/api/stemcells/disk/auto-prepare", body: { enabled: true } },
      ]),
    );
  });
});
