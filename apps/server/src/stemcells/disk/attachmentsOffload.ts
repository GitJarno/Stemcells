// oxlint-disable effecttsgo/node-builtin-import -- Synchronous attachment resolution in upstream attachmentStore needs fast cached fs checks.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as Schema from "effect/Schema";

import { canHold, driveRelative } from "./moves.ts";
import { externalVolumeMount, isVolumeMounted } from "./worktreeVolume.ts";

// Keeps offloaded chat attachments on a connected external drive, remembered by volume UUID so
// renaming the drive follows it. New uploads always stay on the startup drive so unplugging
// never breaks active chats; offloaded files resolve transparently whenever the drive is mounted.

/** Safety buffer kept free on the destination drive (and startup drive when bringing back). */
export const MIN_ATTACHMENTS_FREE_HEADROOM = 512 * 1024 ** 2;

export const AttachmentOffloadRecord = Schema.Struct({
  version: Schema.Literal(1),
  /** The drive's volume UUID (or device id on Linux). */
  driveId: Schema.String,
  driveName: Schema.String,
  /** Path on the drive relative to its mount: `Stemcells/<machine>/attachments`. */
  relative: Schema.String,
  /** Full offload directory path on the drive. */
  path: Schema.String,
  offloadedAt: Schema.Number,
});
export type AttachmentOffloadRecord = typeof AttachmentOffloadRecord.Type;

export const decodeAttachmentOffload = Schema.decodeUnknownEffect(
  Schema.fromJsonString(AttachmentOffloadRecord),
);
export const encodeAttachmentOffload = (record: AttachmentOffloadRecord) =>
  `${JSON.stringify(record, null, 2)}\n`;

export const attachmentsOffloadFile = (stateDir: string) =>
  `${stateDir}/stemcells/attachments-offload.json`;

/** Where this machine's offloaded attachments live on `mount`: `Stemcells/<machine>/attachments`. */
export const attachmentsDriveRelative = (machine: string) => driveRelative(machine, "attachments");

export const attachmentsDrivePath = (mount: string, relative: string) =>
  `${mount.replace(/\/+$/, "")}/${relative}`;

/**
 * True for finalized attachment files (and their `.txt` sidecars) that can be safely moved off
 * the startup drive. Skips hidden files, `.part`/`.tmp` writes in flight, and unclaimed `pending-*`.
 */
export function isOffloadableAttachmentFile(name: string): boolean {
  if (name.length === 0 || name.startsWith(".")) return false;
  if (name.endsWith(".part") || name.endsWith(".tmp")) return false;
  if (name.startsWith("pending-")) return false;
  return true;
}

/**
 * Whether a non-startup drive can hold offloaded attachments: on macOS, APFS or Mac OS Extended
 * (avoids FAT's 4 GB limit and ExFAT reliability issues).
 */
export function canHoldAttachments(input: {
  readonly platform: NodeJS.Platform;
  readonly filesystem: string | null;
}): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  if (input.platform !== "darwin") return { ok: true };
  if (!canHold(input.filesystem)) {
    return {
      ok: false,
      reason: "This drive isn't formatted as APFS or Mac OS Extended.",
    };
  }
  return { ok: true };
}

interface CachedRecord {
  readonly mtimeMs: number;
  readonly path: string | null;
}

const recordCache = new Map<string, CachedRecord>();

/** Clears the cached offload lookup map (called after saving/removing the record and in tests). */
export function clearOffloadLookupCache(): void {
  recordCache.clear();
}

/**
 * Resolves the active, mounted offload directory for `attachmentsDir` (`<stateDir>/attachments`),
 * or null when no offload is configured or its volume is unplugged.
 */
export function readMountedOffloadDir(
  attachmentsDir: string,
  options?: {
    readonly isMounted?: (mount: string) => boolean;
    readonly platform?: NodeJS.Platform;
  },
): string | null {
  const stateDir = NodePath.dirname(NodePath.resolve(attachmentsDir));
  const recordFile = attachmentsOffloadFile(stateDir);
  let stats: NodeFS.Stats;
  try {
    stats = NodeFS.statSync(recordFile);
  } catch {
    recordCache.delete(recordFile);
    return null;
  }

  let offloadPath: string | null;
  const cached = recordCache.get(recordFile);
  if (cached !== undefined && cached.mtimeMs === stats.mtimeMs) {
    offloadPath = cached.path;
  } else {
    offloadPath = null;
    try {
      const parsed = JSON.parse(NodeFS.readFileSync(recordFile, "utf8")) as {
        readonly version?: unknown;
        readonly path?: unknown;
      };
      if (parsed.version === 1 && typeof parsed.path === "string" && parsed.path.length > 0) {
        offloadPath = parsed.path;
      }
    } catch {
      offloadPath = null;
    }
    recordCache.set(recordFile, { mtimeMs: stats.mtimeMs, path: offloadPath });
  }

  if (offloadPath === null) return null;
  const mount = externalVolumeMount(offloadPath, options?.platform);
  if (mount !== null) {
    const checkMounted = options?.isMounted ?? ((target: string) => isVolumeMounted(target));
    if (!checkMounted(mount)) return null;
  }
  return NodeFS.existsSync(offloadPath) ? offloadPath : null;
}
