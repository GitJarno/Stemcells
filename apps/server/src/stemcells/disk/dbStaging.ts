// oxlint-disable effecttsgo/node-builtin-import -- Needs statfs/access/readdir over mounted volumes and node:sqlite's own temp directory.
import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import * as NodeSqlite from "node:sqlite";

import { isLinuxDriveMount, isVolumesMount } from "./drives.ts";
import { externalVolumeMount, isVolumeMounted } from "./worktreeVolume.ts";

// Stages SQLite VACUUM temporary files onto a connected external volume when the database's
// own volume lacks 2× copyBytes (needed for same-volume VACUUM) but has room for 1× copyBytes.
// SQLite's temp directory takes the copy, so the database keeps full ACID rollback safety if power
// or USB drops midway.

/** Safety margin kept free on the external staging volume beyond SQLite's temporary copy. */
export const STAGING_HEADROOM_BYTES = 256 * 1024 ** 2;

export interface StagingVolumeCandidate {
  readonly mount: string;
  readonly freeBytes: number;
  readonly dev: number;
}

export interface StagingProbe {
  readonly listMounts: (platform: NodeJS.Platform) => Promise<ReadonlyArray<string>>;
  readonly statDev: (target: string) => Promise<number | null>;
  readonly freeBytes: (target: string) => Promise<number | null>;
  readonly writable: (target: string) => Promise<boolean>;
}

const listMountedVolumes = async (platform: NodeJS.Platform): Promise<ReadonlyArray<string>> => {
  if (platform === "darwin") {
    const entries = await NodeFSP.readdir("/Volumes", { withFileTypes: true }).catch(
      () => [] as Array<NodeFS.Dirent>,
    );
    const mounts: Array<string> = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const mount = `/Volumes/${entry.name}`;
      if (isVolumesMount(mount) && isVolumeMounted(mount)) {
        mounts.push(mount);
      }
    }
    return mounts;
  }
  if (platform === "linux") {
    const table = await NodeFSP.readFile("/proc/mounts", "utf8").catch(() => "");
    const mounts: Array<string> = [];
    for (const line of table.split("\n")) {
      const fields = line.split(" ");
      const device = fields[0] ?? "";
      const rawMount = fields[1] ?? "";
      if (!device.startsWith("/dev/") || device.startsWith("/dev/loop")) continue;
      const mount = rawMount.replace(/\\040/g, " ");
      if (isLinuxDriveMount(mount)) mounts.push(mount);
    }
    return mounts;
  }
  return [];
};

const defaultProbe: StagingProbe = {
  listMounts: listMountedVolumes,
  statDev: (target) =>
    NodeFSP.stat(target)
      .then((info) => Number(info.dev))
      .catch(() => null),
  freeBytes: (target) =>
    NodeFSP.statfs(target)
      .then((stats) => Number(stats.bavail) * Number(stats.bsize))
      .catch(() => null),
  writable: (target) =>
    NodeFSP.access(target, NodeFSP.constants.W_OK | NodeFSP.constants.X_OK)
      .then(() => true)
      .catch(() => false),
};

/** Reads mounts already chosen by Stemcells (worktrees or attachments offload) for this state dir. */
export async function preferredExternalMounts(
  stateDir: string,
  platform: NodeJS.Platform,
): Promise<ReadonlyArray<string>> {
  const files = [
    NodePath.join(stateDir, "stemcells", "worktree-drive.json"),
    NodePath.join(stateDir, "stemcells", "attachments-offload.json"),
  ];
  const mounts: Array<string> = [];
  for (const file of files) {
    const raw = await NodeFSP.readFile(file, "utf8").catch(() => null);
    if (raw === null) continue;
    try {
      const parsed = JSON.parse(raw) as { readonly path?: unknown };
      if (typeof parsed.path !== "string") continue;
      const mount = externalVolumeMount(parsed.path, platform);
      if (mount !== null && !mounts.includes(mount)) mounts.push(mount);
    } catch {
      // Ignore corrupt or legacy state files.
    }
  }
  return mounts;
}

/**
 * Picks a writable external volume on a different device from `databaseDir` with enough room for
 * `requiredBytes + STAGING_HEADROOM_BYTES`. Prefers `preferredMounts` first, then the most free
 * space. Returns null when no external volume qualifies.
 */
export async function pickExternalStagingVolume(input: {
  readonly databaseDir: string;
  readonly requiredBytes: number;
  readonly platform: NodeJS.Platform;
  readonly preferredMounts?: ReadonlyArray<string>;
  readonly probe?: StagingProbe;
}): Promise<StagingVolumeCandidate | null> {
  if (input.platform !== "darwin" && input.platform !== "linux") return null;
  const probe = input.probe ?? defaultProbe;
  const databaseDev = await probe.statDev(input.databaseDir);
  if (databaseDev === null) return null;

  const needed = Math.max(0, input.requiredBytes) + STAGING_HEADROOM_BYTES;
  const mounts = await probe.listMounts(input.platform);
  const preferred = new Set(input.preferredMounts ?? []);
  const candidates: Array<StagingVolumeCandidate & { readonly preferred: boolean }> = [];

  for (const mount of mounts) {
    const dev = await probe.statDev(mount);
    if (dev === null || dev === databaseDev) continue;
    const freeBytes = await probe.freeBytes(mount);
    if (freeBytes === null || freeBytes < needed) continue;
    // Check existing `<mount>/Stemcells` if present, otherwise the mount root itself.
    const stemcellsDir = NodePath.join(mount, "Stemcells");
    const targetToCheck = (await probe.statDev(stemcellsDir)) !== null ? stemcellsDir : mount;
    if (!(await probe.writable(targetToCheck))) continue;
    candidates.push({ mount, freeBytes, dev, preferred: preferred.has(mount) });
  }

  candidates.sort((left, right) => {
    if (left.preferred !== right.preferred) return left.preferred ? -1 : 1;
    return right.freeBytes - left.freeBytes;
  });

  const best = candidates[0];
  return best === undefined
    ? null
    : { mount: best.mount, freeBytes: best.freeBytes, dev: best.dev };
}

/** Creates a unique staging folder on `mount` for one SQLite VACUUM run. */
export async function createExternalStagingDir(mount: string): Promise<string> {
  const token = NodeCrypto.randomBytes(6).toString("hex");
  const dir = NodePath.join(mount, "Stemcells", `sqlite-tmp-${token}`);
  await NodeFSP.mkdir(dir, { recursive: true });
  return dir;
}

export async function removeExternalStagingDir(dir: string): Promise<void> {
  await NodeFSP.rm(dir, { recursive: true, force: true }).catch(() => undefined);
}

const sqlString = (value: string) => `'${value.replaceAll("'", "''")}'`;

/**
 * Points node:sqlite's temp directory, which every connection in this process shares, at `dir`,
 * returning a restore function. `SQLITE_TMPDIR` can't do this: SQLite reads it once, when the
 * library starts, so setting it later moves nothing.
 */
export function setSqliteTempDirectory(dir: string): () => void {
  const db = new NodeSqlite.DatabaseSync(":memory:");
  try {
    const row = db.prepare("PRAGMA temp_store_directory").get();
    const previous = typeof row?.temp_store_directory === "string" ? row.temp_store_directory : "";
    db.exec(`PRAGMA temp_store_directory = ${sqlString(dir)}`);
    return () => {
      const restorer = new NodeSqlite.DatabaseSync(":memory:");
      try {
        restorer.exec(`PRAGMA temp_store_directory = ${sqlString(previous)}`);
      } finally {
        restorer.close();
      }
    };
  } finally {
    db.close();
  }
}
