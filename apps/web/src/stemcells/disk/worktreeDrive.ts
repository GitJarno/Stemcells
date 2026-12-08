// Where new worktrees go on a machine, read from `/api/stemcells/disk/worktrees`, shared by the
// web and the phone (`apps/mobile/src/stemcells/disk/kit.ts`). Plain TypeScript, one model.

import { DISK_WORKTREES } from "../../../../../stemcells/words/disk.ts";

export const WORKTREE_DRIVE_PATH = "/api/stemcells/disk/worktrees";
export const WORKTREE_DRIVE_EVERY_MS = 10_000;
const MIN_WORKTREE_DRIVE_FREE_BYTES = 2 * 1024 ** 3;

export interface EligibleWorktreeDrive {
  readonly id: string;
  readonly name: string;
  readonly free: number;
  readonly total: number;
  readonly detail: string | null;
  readonly slowLink: boolean;
}

export interface WorktreeDriveAnswer {
  readonly where: "startup" | "drive" | "custom";
  readonly path: string | null;
  readonly drive?: {
    readonly id: string;
    readonly name: string;
    readonly connected: boolean;
    readonly slowLink: boolean;
    readonly free: number | null;
  };
  readonly fallbackActive: boolean;
  readonly spaceInPath: boolean;
  readonly eligibleDrives: ReadonlyArray<EligibleWorktreeDrive>;
}

/** Runtime check so older servers or fallback mocks never hand a wrong shape to the UI. */
export function isWorktreeDriveAnswer(value: unknown): value is WorktreeDriveAnswer {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    (candidate.where === "startup" ||
      candidate.where === "drive" ||
      candidate.where === "custom") &&
    Array.isArray(candidate.eligibleDrives) &&
    typeof candidate.fallbackActive === "boolean" &&
    typeof candidate.spaceInPath === "boolean"
  );
}

/** Eligible drives with at least 2 GB free that are not already selected for new worktrees. */
export function worktreeDriveOffer(
  status: WorktreeDriveAnswer | null,
): ReadonlyArray<EligibleWorktreeDrive> {
  if (status === null || !Array.isArray(status.eligibleDrives)) return [];
  const activeId = status.where === "drive" ? status.drive?.id : null;
  return status.eligibleDrives.filter(
    (drive) => drive.free >= MIN_WORKTREE_DRIVE_FREE_BYTES && drive.id !== activeId,
  );
}

export interface WorktreeDrivePresentation {
  readonly visible: boolean;
  readonly title: string;
  readonly description: string;
  readonly warnings: ReadonlyArray<string>;
  readonly tone: "plain" | "error";
  /** Value for a drive selector: `"startup"`, a drive id, or null for a custom path. */
  readonly selectedValue: string | null;
}

/** What Settings › Disk and Settings › Worktrees draw for the current worktree drive state. */
export function worktreeDrivePresentation(
  status: WorktreeDriveAnswer | null,
): WorktreeDrivePresentation {
  if (status === null || !Array.isArray(status.eligibleDrives)) {
    return {
      visible: false,
      title: DISK_WORKTREES.title,
      description: "",
      warnings: [],
      tone: "plain",
      selectedValue: "startup",
    };
  }
  const hasDrives = status.eligibleDrives.length > 0;
  const visible = hasDrives || status.where === "drive" || status.fallbackActive;
  const warnings: Array<string> = [];
  if (status.drive?.connected && status.drive.slowLink) {
    warnings.push(DISK_WORKTREES.slowLinkNote);
  }
  if (status.spaceInPath && !status.fallbackActive) {
    warnings.push(DISK_WORKTREES.spaceInPathNote);
  }
  if (status.where === "drive" && status.drive !== undefined) {
    return {
      visible,
      title: `${DISK_WORKTREES.title} · ${DISK_WORKTREES.onDrive(status.drive.name)}`,
      description: status.drive.connected
        ? DISK_WORKTREES.onDriveNote(status.drive.name)
        : DISK_WORKTREES.disconnectedNote(status.drive.name),
      warnings,
      tone: status.drive.connected ? "plain" : "error",
      selectedValue: status.drive.connected ? status.drive.id : null,
    };
  }
  if (status.where === "custom" && status.path !== null) {
    return {
      visible,
      title: DISK_WORKTREES.title,
      description: status.fallbackActive
        ? DISK_WORKTREES.customDisconnectedNote
        : DISK_WORKTREES.customNote(status.path),
      warnings,
      tone: status.fallbackActive ? "error" : "plain",
      selectedValue: null,
    };
  }
  return {
    visible,
    title: DISK_WORKTREES.title,
    description: DISK_WORKTREES.onMacNote,
    warnings,
    tone: "plain",
    selectedValue: "startup",
  };
}
