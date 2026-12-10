// Turns upstream's `HostResourcesSnapshot.disks` into Stemcells' Drive shape, so the Mac and the
// phone list every mounted disk on vanilla T3, Linux, and Windows servers without needing our own
// `/api/stemcells/disk/drives` route.

export interface SnapshotDisk {
  readonly mount: string;
  readonly label?: string | undefined;
  readonly freeBytes: number;
  readonly totalBytes: number;
  readonly isT3Storage?: boolean | undefined;
}

export interface SnapshotDiskFigures {
  readonly free: number;
  readonly total: number;
  readonly disks?: ReadonlyArray<SnapshotDisk>;
}

export interface SnapshotDrive {
  readonly id: string;
  readonly name: string;
  readonly role: "startup" | "internal" | "external";
  readonly total: number;
  readonly free: number;
  readonly detail: string | null;
  readonly lookInside: boolean;
  readonly canLookInside: boolean;
}

export const SNAPSHOT_DRIVE_PREFIX = "snapshot:";

const STARTUP_DRIVE = "startup";
const WINDOWS_DRIVE_ROOT = /^([A-Za-z]):\\?$/;
const EXTERNAL_MOUNT = /^\/(?:Volumes|mnt|media)\//i;

/** Whether `driveId` came from `HostResourcesSnapshot.disks` (read-only figures, no folder walk). */
export function isSnapshotDrive(driveId: string): boolean {
  return driveId.startsWith(SNAPSHOT_DRIVE_PREFIX);
}

/** Disk summary from a host-resources snapshot, falling back to `disks` totals if `diskFreeBytes` is absent. */
export function diskFiguresFromSnapshot(snapshot: {
  readonly diskFreeBytes?: number | null | undefined;
  readonly diskTotalBytes?: number | null | undefined;
  readonly disks?: ReadonlyArray<SnapshotDisk> | undefined;
}): SnapshotDiskFigures | null {
  const disks = (snapshot.disks ?? []).filter((disk) => disk.totalBytes > 0);
  if (snapshot.diskFreeBytes != null && snapshot.diskTotalBytes != null) {
    return {
      free: snapshot.diskFreeBytes,
      total: snapshot.diskTotalBytes,
      ...(disks.length > 0 ? { disks } : {}),
    };
  }
  if (disks.length === 0) return null;
  let total = 0;
  let free = 0;
  for (const disk of disks) {
    total += disk.totalBytes;
    free += Math.min(disk.totalBytes, Math.max(0, disk.freeBytes));
  }
  return total > 0 ? { free, total, disks } : null;
}

function mountDisplayName(disk: Pick<SnapshotDisk, "mount" | "label">): string {
  const driveMatch = WINDOWS_DRIVE_ROOT.exec(disk.mount);
  if (driveMatch) {
    const drive = `${driveMatch[1]!.toUpperCase()}:`;
    return disk.label ? `${disk.label} (${drive})` : drive;
  }
  if (disk.label) return disk.label;
  if (EXTERNAL_MOUNT.test(disk.mount)) {
    const parts = disk.mount.replace(/\/+$/, "").split("/");
    const tail = parts.at(-1);
    if (tail) return tail;
  }
  return disk.mount;
}

function clampFree(disk: Pick<SnapshotDisk, "freeBytes" | "totalBytes">): number {
  return Math.min(disk.totalBytes, Math.max(0, disk.freeBytes));
}

/**
 * Every drive a host-resources snapshot knows, startup first. Falls back to the single home volume
 * for older servers that don't send `disks`.
 */
export function drivesFromHostSnapshot(
  snapshot: SnapshotDiskFigures | null | undefined,
  startupLabel: string,
): ReadonlyArray<SnapshotDrive> {
  if (!snapshot) return [];
  const valid = (snapshot.disks ?? []).filter((disk) => disk.totalBytes > 0);
  if (valid.length === 0) {
    return [
      {
        id: STARTUP_DRIVE,
        name: startupLabel,
        role: "startup",
        total: snapshot.total,
        free: snapshot.free,
        detail: null,
        lookInside: true,
        canLookInside: false,
      },
    ];
  }
  const startupIndex = Math.max(
    0,
    valid.findIndex((disk) => disk.isT3Storage === true) !== -1
      ? valid.findIndex((disk) => disk.isT3Storage === true)
      : valid.findIndex((disk) => disk.mount === "/"),
  );
  const startup = valid[startupIndex]!;
  const others = valid.filter((_, index) => index !== startupIndex);
  const startupName =
    valid.length === 1 || startup.mount === "/" ? startupLabel : mountDisplayName(startup);
  return [
    {
      id: STARTUP_DRIVE,
      name: startupName,
      role: "startup",
      total: startup.totalBytes,
      free: clampFree(startup),
      detail: startup.label && startup.label !== startupName ? startup.mount : null,
      lookInside: true,
      canLookInside: false,
    },
    ...others.map((disk): SnapshotDrive => {
      const name = mountDisplayName(disk);
      return {
        id: `${SNAPSHOT_DRIVE_PREFIX}${disk.mount}`,
        name,
        role: EXTERNAL_MOUNT.test(disk.mount) ? "external" : "internal",
        total: disk.totalBytes,
        free: clampFree(disk),
        detail: name !== disk.mount ? disk.mount : null,
        lookInside: false,
        canLookInside: false,
      };
    }),
  ];
}
