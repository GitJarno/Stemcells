import { DISK_ATTACHMENTS, diskBytes } from "../../../../../stemcells/words/disk.ts";
import { DISK_PATH } from "./wire";

// Pure wire types and presentation helpers for Settings › Disk's attachments offload panel,
// shared between the Mac's web view and the phone's Disk screen (`apps/mobile/src/stemcells/disk/kit.ts`).

export const ATTACHMENTS_OFFLOAD_PATH = `${DISK_PATH}/attachments`;
export const ATTACHMENTS_OFFLOAD_EVERY_MS = { idle: 15_000, active: 1_500 } as const;

export interface EligibleAttachmentDrive {
  readonly id: string;
  readonly name: string;
  readonly free: number;
  readonly total: number;
  readonly detail: string | null;
  readonly slowLink: boolean;
}

export interface AttachmentOffloadJob {
  readonly direction: "offload" | "back";
  readonly driveName: string;
  readonly phase: "measuring" | "copying" | "finishing";
  readonly doneBytes: number;
  readonly totalBytes: number;
  readonly doneFiles: number;
  readonly totalFiles: number;
}

export interface AttachmentOffloadOutcome {
  readonly direction: "offload" | "back";
  readonly driveName: string;
  readonly ok: boolean;
  readonly movedFiles: number;
  readonly movedBytes: number;
  readonly reason: string | null;
  readonly at: number;
}

export interface AttachmentsOffloadAnswer {
  readonly localBytes: number;
  readonly localCount: number;
  readonly offloadedBytes: number | null;
  readonly offloadedCount: number | null;
  readonly drive?: {
    readonly id: string;
    readonly name: string;
    readonly connected: boolean;
    readonly slowLink: boolean;
    readonly free: number | null;
  };
  readonly eligibleDrives: ReadonlyArray<EligibleAttachmentDrive>;
  readonly job: AttachmentOffloadJob | null;
  readonly last: AttachmentOffloadOutcome | null;
}

/** Guards against older servers or mock routes returning a different JSON shape. */
export function isAttachmentsOffloadAnswer(value: unknown): value is AttachmentsOffloadAnswer {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.localBytes === "number" &&
    typeof candidate.localCount === "number" &&
    (candidate.offloadedBytes === null || typeof candidate.offloadedBytes === "number") &&
    (candidate.offloadedCount === null || typeof candidate.offloadedCount === "number") &&
    Array.isArray(candidate.eligibleDrives)
  );
}

/** Returns a newly finished job outcome when transitioning from running to done. */
export function attachmentsOffloadEnded(
  previous: AttachmentsOffloadAnswer | null,
  next: AttachmentsOffloadAnswer,
): AttachmentOffloadOutcome | null {
  if (next.last === null || next.job !== null) return null;
  if (previous === null) return null;
  if (previous.last?.at === next.last.at) return null;
  return next.last;
}

export interface AttachmentsOffloadPresentation {
  readonly visible: boolean;
  readonly title: string;
  readonly description: string;
  readonly tone: "muted" | "error";
  readonly progress: number | null;
  readonly sizeBytes: number | null;
  readonly canOffload: boolean;
  readonly canBringBack: boolean;
  readonly targetDrives: ReadonlyArray<EligibleAttachmentDrive>;
}

const FAILURE_SHOW_MS = 10 * 60_000;

/** Pure view-model for both web and mobile Disk › Attachments cards. */
export function attachmentsOffloadPresentation(
  status: AttachmentsOffloadAnswer | null,
  nowMs: number,
): AttachmentsOffloadPresentation {
  if (status === null) {
    return {
      visible: false,
      title: DISK_ATTACHMENTS.title,
      description: "",
      tone: "muted",
      progress: null,
      sizeBytes: null,
      canOffload: false,
      canBringBack: false,
      targetDrives: [],
    };
  }

  const hasDrive = status.drive !== undefined;
  const visible =
    status.job !== null || hasDrive || (status.localCount > 0 && status.eligibleDrives.length > 0);
  if (!visible) {
    return {
      visible: false,
      title: DISK_ATTACHMENTS.title,
      description: "",
      tone: "muted",
      progress: null,
      sizeBytes: null,
      canOffload: false,
      canBringBack: false,
      targetDrives: [],
    };
  }

  if (status.job !== null) {
    const { job } = status;
    const progress =
      job.phase === "copying" && job.totalBytes > 0
        ? Math.min(1, Math.max(0, job.doneBytes / job.totalBytes))
        : job.phase === "finishing"
          ? 1
          : null;
    const description =
      job.phase === "measuring"
        ? DISK_ATTACHMENTS.measuring
        : job.phase === "finishing"
          ? DISK_ATTACHMENTS.finishing
          : DISK_ATTACHMENTS.progress(
              diskBytes(job.doneBytes),
              diskBytes(job.totalBytes),
              job.doneFiles,
              job.totalFiles,
            );
    return {
      visible: true,
      title:
        job.direction === "offload"
          ? DISK_ATTACHMENTS.offloading(job.driveName)
          : DISK_ATTACHMENTS.bringingBack(job.driveName),
      description,
      tone: "muted",
      progress,
      sizeBytes: job.totalBytes > 0 ? job.totalBytes : null,
      canOffload: false,
      canBringBack: false,
      targetDrives: [],
    };
  }

  const recentError =
    status.last !== null && !status.last.ok && nowMs - status.last.at < FAILURE_SHOW_MS
      ? status.last.reason
      : null;

  if (status.drive !== undefined) {
    const localSize = status.localCount > 0 ? diskBytes(status.localBytes) : null;
    if (!status.drive.connected) {
      return {
        visible: true,
        title: DISK_ATTACHMENTS.title,
        description: recentError ?? DISK_ATTACHMENTS.disconnectedNote(status.drive.name, localSize),
        tone: recentError !== null ? "error" : "muted",
        progress: null,
        sizeBytes: status.localBytes > 0 ? status.localBytes : null,
        canOffload: false,
        canBringBack: false,
        targetDrives: [],
      };
    }
    const offloadedBytes = status.offloadedBytes ?? 0;
    const matchedDrive = status.eligibleDrives.filter((drive) => drive.id === status.drive?.id);
    return {
      visible: true,
      title: DISK_ATTACHMENTS.title,
      description:
        recentError ??
        DISK_ATTACHMENTS.offloadedNote(status.drive.name, diskBytes(offloadedBytes), localSize),
      tone: recentError !== null ? "error" : "muted",
      progress: null,
      sizeBytes: offloadedBytes + status.localBytes,
      canOffload: status.localCount > 0 && matchedDrive.length > 0,
      canBringBack: (status.offloadedCount ?? 0) > 0 || offloadedBytes > 0,
      targetDrives: matchedDrive,
    };
  }

  return {
    visible: true,
    title: DISK_ATTACHMENTS.title,
    description:
      recentError ?? DISK_ATTACHMENTS.localNote(status.localCount, diskBytes(status.localBytes)),
    tone: recentError !== null ? "error" : "muted",
    progress: null,
    sizeBytes: status.localBytes,
    canOffload: status.localCount > 0 && status.eligibleDrives.length > 0,
    canBringBack: false,
    targetDrives: status.eligibleDrives,
  };
}
