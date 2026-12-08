// The disk routes' answers, as a machine's server sends them (`apps/server/src/stemcells/disk/
// http.ts`): plain types, so the web and the phone read one shape.

export type WorktreeCellStatus = "active" | "settled" | "orphan";

/** `GET /api/stemcells/disk`, as the server sends it. */
export interface DiskItem {
  readonly path: string;
  readonly name: string;
  readonly bytes: number;
  readonly status?: WorktreeCellStatus;
  readonly detail?: string;
  readonly command?: string;
}

export interface DiskSnapshots {
  readonly count: number;
  readonly names: ReadonlyArray<string>;
}

export interface DiskReading {
  readonly volume: {
    readonly total: number;
    readonly free: number;
    readonly used: number;
    /** How little free space warns the person, once they chose. */
    readonly warnBelow?: number;
    /** The free space the phone's disk notice was hidden at, while that stands. */
    readonly hiddenAt?: number;
    /** Whether this machine auto-prepares a read-only cleanup Cell under `warnBelow`. */
    readonly autoPrepare?: boolean;
  };
  readonly scanning: boolean;
  readonly counted: number;
  /** True while `map` is a live in-progress snapshot of an initial scan. */
  readonly live?: boolean;
  readonly map: {
    readonly measuredAt: number;
    readonly partial: boolean;
    readonly measured: number;
    readonly buckets: ReadonlyArray<{
      readonly kind: string;
      readonly title: string;
      readonly bytes: number;
      readonly items: ReadonlyArray<DiskItem>;
    }>;
    readonly findings: ReadonlyArray<{
      readonly kind: string;
      readonly title: string;
      readonly note: string;
      readonly risk: "low" | "medium";
      readonly bytes: number;
      readonly countLabel: string | null;
      readonly paths: ReadonlyArray<DiskItem>;
    }>;
    readonly unreadable: ReadonlyArray<string>;
    readonly snapshots?: DiskSnapshots;
  } | null;
}

export const DISK_PATH = "/api/stemcells/disk";

export const STARTUP_DRIVE = "startup";

/** `GET /api/stemcells/disk/drives`, one drive. */
export interface Drive {
  readonly id: string;
  readonly name: string;
  readonly role: "startup" | "internal" | "external";
  readonly total: number;
  readonly free: number;
  readonly detail: string | null;
  readonly lookInside: boolean;
  readonly canLookInside: boolean;
  /** True when macOS reports a USB 2.0 (480 Mb/s) or slower link. */
  readonly slowLink?: boolean;
}

/** A drive's reading: the startup drive's measurement, or a look inside another (`/drive`). */
export interface DriveReading extends DiskReading {
  readonly drive?: Drive;
  readonly denied?: boolean;
}

export interface MachineDrives {
  /** "unknown": no answer yet, or a server with no drives route, which leaves the snapshot's disk. */
  readonly status: "unknown" | "known";
  readonly drives: ReadonlyArray<Drive>;
  readonly warnBelow?: number;
}
