import { describe, expect, it } from "vite-plus/test";

import {
  diskFiguresFromSnapshot,
  drivesFromHostSnapshot,
  isSnapshotDrive,
} from "./snapshotDrives.ts";

describe("drivesFromHostSnapshot", () => {
  it("falls back to the single startup volume when an older server omits disks", () => {
    expect(drivesFromHostSnapshot({ free: 40e9, total: 500e9 }, "Mac Studio")).toEqual([
      {
        id: "startup",
        name: "Mac Studio",
        role: "startup",
        total: 500e9,
        free: 40e9,
        detail: null,
        lookInside: true,
        canLookInside: false,
      },
    ]);
    expect(drivesFromHostSnapshot(null, "Mac Studio")).toEqual([]);
  });

  it("maps macOS and Linux multi-disk snapshots with T3 storage first", () => {
    const drives = drivesFromHostSnapshot(
      {
        free: 120e9,
        total: 1000e9,
        disks: [
          {
            mount: "/Volumes/Samsung T7",
            label: "Samsung T7",
            freeBytes: 800e9,
            totalBytes: 2000e9,
          },
          { mount: "/", freeBytes: 120e9, totalBytes: 1000e9, isT3Storage: true },
          { mount: "/work", freeBytes: 300e9, totalBytes: 500e9 },
        ],
      },
      "This Mac",
    );
    expect(drives).toEqual([
      {
        id: "startup",
        name: "This Mac",
        role: "startup",
        total: 1000e9,
        free: 120e9,
        detail: null,
        lookInside: true,
        canLookInside: false,
      },
      {
        id: "snapshot:/Volumes/Samsung T7",
        name: "Samsung T7",
        role: "external",
        total: 2000e9,
        free: 800e9,
        detail: "/Volumes/Samsung T7",
        lookInside: false,
        canLookInside: false,
      },
      {
        id: "snapshot:/work",
        name: "/work",
        role: "internal",
        total: 500e9,
        free: 300e9,
        detail: null,
        lookInside: false,
        canLookInside: false,
      },
    ]);
    expect(isSnapshotDrive(drives[0]!.id)).toBe(false);
    expect(isSnapshotDrive(drives[1]!.id)).toBe(true);
  });

  it("formats Windows drive letters cleanly", () => {
    const drives = drivesFromHostSnapshot(
      {
        free: 80e9,
        total: 500e9,
        disks: [
          {
            mount: "C:\\",
            label: "Windows",
            freeBytes: 80e9,
            totalBytes: 500e9,
            isT3Storage: true,
          },
          { mount: "D:\\", freeBytes: 900e9, totalBytes: 2000e9 },
        ],
      },
      "Workstation",
    );
    expect(drives.map((drive) => ({ id: drive.id, name: drive.name, role: drive.role }))).toEqual([
      { id: "startup", name: "Windows (C:)", role: "startup" },
      { id: "snapshot:D:\\", name: "D:", role: "internal" },
    ]);
  });

  it("derives totals from disks when diskFreeBytes is unreadable", () => {
    expect(
      diskFiguresFromSnapshot({
        diskFreeBytes: null,
        diskTotalBytes: null,
        disks: [
          { mount: "/", freeBytes: 100e9, totalBytes: 500e9 },
          { mount: "/data", freeBytes: 200e9, totalBytes: 500e9 },
        ],
      }),
    ).toEqual({
      free: 300e9,
      total: 1000e9,
      disks: [
        { mount: "/", freeBytes: 100e9, totalBytes: 500e9 },
        { mount: "/data", freeBytes: 200e9, totalBytes: 500e9 },
      ],
    });
  });
});
