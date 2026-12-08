import { describe, expect, it } from "vite-plus/test";

import {
  isWorktreeDriveAnswer,
  worktreeDriveOffer,
  worktreeDrivePresentation,
  type WorktreeDriveAnswer,
} from "./worktreeDrive";

const FAST_DRIVE = {
  id: "drive-fast",
  name: "ExternalSSD",
  free: 200e9,
  total: 1e12,
  detail: "USB · APFS",
  slowLink: false,
} as const;

const SLOW_DRIVE = {
  id: "drive-slow",
  name: "External Drive",
  free: 300e9,
  total: 1e12,
  detail: "USB · APFS",
  slowLink: true,
} as const;

describe("isWorktreeDriveAnswer", () => {
  it("accepts valid answers and rejects unrelated payloads", () => {
    expect(isWorktreeDriveAnswer(null)).toBe(false);
    expect(isWorktreeDriveAnswer({ volume: { total: 1 }, map: null })).toBe(false);
    expect(
      isWorktreeDriveAnswer({
        where: "startup",
        path: null,
        fallbackActive: false,
        spaceInPath: false,
        eligibleDrives: [],
      }),
    ).toBe(true);
  });
});

describe("worktreeDriveOffer", () => {
  it("offers eligible drives with at least 2 GB free that are not already active", () => {
    const status: WorktreeDriveAnswer = {
      where: "drive",
      path: "/Volumes/ExternalSSD/Stemcells/m/worktrees",
      drive: {
        id: "drive-fast",
        name: "ExternalSSD",
        connected: true,
        slowLink: false,
        free: 200e9,
      },
      fallbackActive: false,
      spaceInPath: false,
      eligibleDrives: [
        FAST_DRIVE,
        SLOW_DRIVE,
        { ...FAST_DRIVE, id: "drive-small", name: "Small", free: 500e6 },
      ],
    };
    expect(worktreeDriveOffer(status).map((d) => d.id)).toEqual(["drive-slow"]);
  });
});

describe("worktreeDrivePresentation", () => {
  it("hides when on startup with no eligible external drives", () => {
    const view = worktreeDrivePresentation({
      where: "startup",
      path: null,
      fallbackActive: false,
      spaceInPath: false,
      eligibleDrives: [],
    });
    expect(view.visible).toBe(false);
    expect(view.selectedValue).toBe("startup");
  });

  it("shows USB 2.0 and space-in-path warnings when active on a slow spaced drive", () => {
    const view = worktreeDrivePresentation({
      where: "drive",
      path: "/Volumes/External Drive/Stemcells/m/worktrees",
      drive: {
        id: "drive-slow",
        name: "External Drive",
        connected: true,
        slowLink: true,
        free: 300e9,
      },
      fallbackActive: false,
      spaceInPath: true,
      eligibleDrives: [SLOW_DRIVE],
    });
    expect(view.visible).toBe(true);
    expect(view.tone).toBe("plain");
    expect(view.selectedValue).toBe("drive-slow");
    expect(view.warnings).toHaveLength(2);
    expect(view.warnings[0]).toContain("480 Mb/s");
    expect(view.warnings[1]).toContain("space");
  });

  it("reports error tone and fallback notice when the chosen drive is disconnected", () => {
    const view = worktreeDrivePresentation({
      where: "drive",
      path: "/Volumes/ExternalSSD/Stemcells/m/worktrees",
      drive: {
        id: "drive-fast",
        name: "ExternalSSD",
        connected: false,
        slowLink: false,
        free: null,
      },
      fallbackActive: true,
      spaceInPath: false,
      eligibleDrives: [],
    });
    expect(view.visible).toBe(true);
    expect(view.tone).toBe("error");
    expect(view.selectedValue).toBeNull();
    expect(view.description).toContain("isn't connected");
  });
});
