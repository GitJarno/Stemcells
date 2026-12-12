// oxlint-disable effecttsgo/node-builtin-import -- Plain Node test verifying real SQLite VACUUM temp file placement.
import * as NodeFS from "node:fs";
import * as NodeFSP from "node:fs/promises";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeSqlite from "node:sqlite";

import { afterEach, describe, expect, it } from "vite-plus/test";

import {
  createExternalStagingDir,
  pickExternalStagingVolume,
  preferredExternalMounts,
  removeExternalStagingDir,
  setSqliteTempDirectory,
  STAGING_HEADROOM_BYTES,
  type StagingProbe,
} from "./dbStaging.ts";

const tempDirs: Array<string> = [];
const freshDir = () => {
  const dir = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "stemcells-db-staging-"));
  tempDirs.push(dir);
  return dir;
};

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    NodeFS.rmSync(dir, { recursive: true, force: true });
  }
});

const makeProbe = (input: {
  readonly mounts: ReadonlyArray<string>;
  readonly devs: Readonly<Record<string, number>>;
  readonly free: Readonly<Record<string, number>>;
  readonly writable: Readonly<Record<string, boolean>>;
}): StagingProbe => ({
  listMounts: async () => input.mounts,
  statDev: async (target) => input.devs[target] ?? null,
  freeBytes: async (target) => input.free[target] ?? null,
  writable: async (target) => input.writable[target] ?? false,
});

describe("pickExternalStagingVolume", () => {
  const GB = 1024 ** 3;

  it("picks the largest writable external volume on a different device", async () => {
    const probe = makeProbe({
      mounts: ["/Volumes/Small", "/Volumes/Big", "/Volumes/ReadOnly", "/Volumes/SameDev"],
      devs: {
        "/data": 1,
        "/Volumes/Small": 2,
        "/Volumes/Big": 3,
        "/Volumes/ReadOnly": 4,
        "/Volumes/SameDev": 1,
      },
      free: {
        "/Volumes/Small": 10 * GB,
        "/Volumes/Big": 80 * GB,
        "/Volumes/ReadOnly": 200 * GB,
        "/Volumes/SameDev": 500 * GB,
      },
      writable: {
        "/Volumes/Small": true,
        "/Volumes/Big": true,
        "/Volumes/ReadOnly": false,
        "/Volumes/SameDev": true,
      },
    });

    const picked = await pickExternalStagingVolume({
      databaseDir: "/data",
      requiredBytes: 5 * GB,
      platform: "darwin",
      probe,
    });
    expect(picked).toEqual({ mount: "/Volumes/Big", freeBytes: 80 * GB, dev: 3 });
  });

  it("prefers a configured Stemcells mount over a larger unrelated drive", async () => {
    const probe = makeProbe({
      mounts: ["/Volumes/WorkDrive", "/Volumes/BackupDrive"],
      devs: { "/data": 1, "/Volumes/WorkDrive": 2, "/Volumes/BackupDrive": 3 },
      free: { "/Volumes/WorkDrive": 20 * GB, "/Volumes/BackupDrive": 200 * GB },
      writable: { "/Volumes/WorkDrive": true, "/Volumes/BackupDrive": true },
    });

    const picked = await pickExternalStagingVolume({
      databaseDir: "/data",
      requiredBytes: 5 * GB,
      platform: "darwin",
      preferredMounts: ["/Volumes/WorkDrive"],
      probe,
    });
    expect(picked?.mount).toBe("/Volumes/WorkDrive");
  });

  it("rejects volumes that lack requiredBytes plus staging headroom", async () => {
    const probe = makeProbe({
      mounts: ["/Volumes/Tight"],
      devs: { "/data": 1, "/Volumes/Tight": 2 },
      free: { "/Volumes/Tight": 5 * GB + STAGING_HEADROOM_BYTES - 1 },
      writable: { "/Volumes/Tight": true },
    });

    const picked = await pickExternalStagingVolume({
      databaseDir: "/data",
      requiredBytes: 5 * GB,
      platform: "darwin",
      probe,
    });
    expect(picked).toBeNull();
  });

  it("returns null on win32", async () => {
    const picked = await pickExternalStagingVolume({
      databaseDir: "C:\\data",
      requiredBytes: 1024,
      platform: "win32",
    });
    expect(picked).toBeNull();
  });
});

describe("preferredExternalMounts", () => {
  it("reads mounts from worktree-drive.json and attachments-offload.json", async () => {
    const stateDir = freshDir();
    NodeFS.mkdirSync(NodePath.join(stateDir, "stemcells"), { recursive: true });
    NodeFS.writeFileSync(
      NodePath.join(stateDir, "stemcells", "worktree-drive.json"),
      JSON.stringify({ path: "/Volumes/DriveA/Stemcells/mac/worktrees" }),
    );
    NodeFS.writeFileSync(
      NodePath.join(stateDir, "stemcells", "attachments-offload.json"),
      JSON.stringify({ path: "/Volumes/DriveB/Stemcells/mac/attachments" }),
    );
    expect(await preferredExternalMounts(stateDir, "darwin")).toEqual([
      "/Volumes/DriveA",
      "/Volumes/DriveB",
    ]);
  });
});

describe("setSqliteTempDirectory + VACUUM", () => {
  it("directs another connection's VACUUM temp files into the staging directory, then restores it", async () => {
    const root = freshDir();
    const dbPath = NodePath.join(root, "state.sqlite");
    const fakeMount = NodePath.join(root, "mount");
    NodeFS.mkdirSync(fakeMount, { recursive: true });

    const db = new NodeSqlite.DatabaseSync(dbPath);
    db.exec("PRAGMA journal_mode = WAL; PRAGMA temp_store = FILE; CREATE TABLE notes (body TEXT);");
    const insert = db.prepare("INSERT INTO notes VALUES (?)");
    const payload = "x".repeat(20_000);
    for (let i = 0; i < 400; i += 1) insert.run(payload);
    db.exec("DELETE FROM notes WHERE rowid % 2 = 0;");
    db.exec("PRAGMA wal_checkpoint(TRUNCATE);");
    const sizeBefore = NodeFS.statSync(dbPath).size;

    const stagingDir = await createExternalStagingDir(fakeMount);
    const seen: Array<string> = [];
    const watcher = NodeFS.watch(stagingDir, (_event, name) => {
      if (typeof name === "string") seen.push(name);
    });

    const tempDirectory = () => {
      const probe = new NodeSqlite.DatabaseSync(":memory:");
      try {
        return probe.prepare("PRAGMA temp_store_directory").get()?.temp_store_directory;
      } finally {
        probe.close();
      }
    };
    const before = tempDirectory();
    let restore: (() => void) | null = null;
    try {
      // Wait for macOS FSEvents to attach before running synchronous VACUUM.
      const probePath = NodePath.join(stagingDir, ".watch-ready");
      await NodeFSP.writeFile(probePath, "");
      await expect.poll(() => seen.includes(".watch-ready"), { timeout: 10_000 }).toBe(true);
      await NodeFSP.rm(probePath, { force: true });

      restore = setSqliteTempDirectory(stagingDir);
      expect(tempDirectory()).toBe(stagingDir);
      db.exec("VACUUM;");
      await expect
        .poll(() => seen.some((name) => name.startsWith("etilqs_")), { timeout: 10_000 })
        .toBe(true);
    } finally {
      restore?.();
      watcher.close();
      db.close();
    }

    expect(NodeFS.statSync(dbPath).size).toBeLessThan(sizeBefore);
    expect(tempDirectory()).toBe(before);

    await removeExternalStagingDir(stagingDir);
    expect(await NodeFSP.stat(stagingDir).catch(() => null)).toBeNull();
  });
});
