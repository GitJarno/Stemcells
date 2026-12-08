import { describe, expect, it } from "vite-plus/test";

import {
  attachmentsOffloadEnded,
  attachmentsOffloadPresentation,
  isAttachmentsOffloadAnswer,
  type AttachmentsOffloadAnswer,
} from "./attachmentsOffload";

const GB = 1024 ** 3;

const baseStatus = (
  overrides: Partial<AttachmentsOffloadAnswer> = {},
): AttachmentsOffloadAnswer => ({
  localBytes: 0,
  localCount: 0,
  offloadedBytes: null,
  offloadedCount: null,
  eligibleDrives: [],
  job: null,
  last: null,
  ...overrides,
});

describe("isAttachmentsOffloadAnswer", () => {
  it("accepts valid payloads and rejects DiskReading or partial payloads", () => {
    expect(isAttachmentsOffloadAnswer(baseStatus())).toBe(true);
    expect(isAttachmentsOffloadAnswer(null)).toBe(false);
    expect(isAttachmentsOffloadAnswer({ volume: { total: 100, free: 50 }, map: null })).toBe(false);
    expect(isAttachmentsOffloadAnswer({ localBytes: 10 })).toBe(false);
  });
});

describe("attachmentsOffloadPresentation", () => {
  it("stays hidden when there is no offloaded drive and either no local files or no eligible drive", () => {
    expect(attachmentsOffloadPresentation(null, 1_000).visible).toBe(false);
    expect(
      attachmentsOffloadPresentation(baseStatus({ localBytes: 2 * GB, localCount: 10 }), 1_000)
        .visible,
    ).toBe(false);
    expect(
      attachmentsOffloadPresentation(
        baseStatus({
          eligibleDrives: [
            {
              id: "d1",
              name: "External",
              free: 200 * GB,
              total: 1000 * GB,
              detail: "USB · APFS",
              slowLink: false,
            },
          ],
        }),
        1_000,
      ).visible,
    ).toBe(false);
  });

  it("offers offload when local attachments and an eligible drive exist", () => {
    const view = attachmentsOffloadPresentation(
      baseStatus({
        localBytes: 11 * GB,
        localCount: 420,
        eligibleDrives: [
          {
            id: "d1",
            name: "External",
            free: 300 * GB,
            total: 1000 * GB,
            detail: "USB · APFS",
            slowLink: false,
          },
        ],
      }),
      1_000,
    );
    expect(view.visible).toBe(true);
    expect(view.canOffload).toBe(true);
    expect(view.canBringBack).toBe(false);
    expect(view.sizeBytes).toBe(11 * GB);
    expect(view.targetDrives).toHaveLength(1);
  });

  it("shows progress while copying and hides action buttons", () => {
    const view = attachmentsOffloadPresentation(
      baseStatus({
        localBytes: 10 * GB,
        localCount: 100,
        job: {
          direction: "offload",
          driveName: "External",
          phase: "copying",
          doneBytes: 4 * GB,
          totalBytes: 10 * GB,
          doneFiles: 40,
          totalFiles: 100,
        },
      }),
      1_000,
    );
    expect(view.visible).toBe(true);
    expect(view.progress).toBeCloseTo(0.4);
    expect(view.canOffload).toBe(false);
    expect(view.canBringBack).toBe(false);
  });

  it("shows both offload-new and bring-back when connected with newer local files", () => {
    const view = attachmentsOffloadPresentation(
      baseStatus({
        localBytes: 1 * GB,
        localCount: 5,
        offloadedBytes: 10 * GB,
        offloadedCount: 200,
        drive: { id: "d1", name: "External", connected: true, slowLink: true, free: 250 * GB },
        eligibleDrives: [
          {
            id: "d1",
            name: "External",
            free: 250 * GB,
            total: 1000 * GB,
            detail: "USB · APFS",
            slowLink: true,
          },
        ],
      }),
      1_000,
    );
    expect(view.visible).toBe(true);
    expect(view.canOffload).toBe(true);
    expect(view.canBringBack).toBe(true);
    expect(view.sizeBytes).toBe(11 * GB);
  });

  it("shows a calm disconnected notice when the offload drive is unplugged", () => {
    const view = attachmentsOffloadPresentation(
      baseStatus({
        localBytes: 500_000_000,
        localCount: 2,
        drive: { id: "d1", name: "External", connected: false, slowLink: false, free: null },
      }),
      1_000,
    );
    expect(view.visible).toBe(true);
    expect(view.canOffload).toBe(false);
    expect(view.canBringBack).toBe(false);
    expect(view.description).toContain("isn't connected");
  });
});

describe("attachmentsOffloadEnded", () => {
  it("reports a newly finished job once and ignores unchanged outcomes", () => {
    const running = baseStatus({
      job: {
        direction: "offload",
        driveName: "External",
        phase: "copying",
        doneBytes: 10,
        totalBytes: 20,
        doneFiles: 1,
        totalFiles: 2,
      },
    });
    const done = baseStatus({
      last: {
        direction: "offload",
        driveName: "External",
        ok: true,
        movedFiles: 2,
        movedBytes: 20,
        reason: null,
        at: 5_000,
      },
    });
    expect(attachmentsOffloadEnded(null, done)).toBeNull();
    expect(attachmentsOffloadEnded(running, done)?.at).toBe(5_000);
    expect(attachmentsOffloadEnded(done, done)).toBeNull();
  });
});
