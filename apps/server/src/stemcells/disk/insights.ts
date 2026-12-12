// oxlint-disable effecttsgo/node-builtin-import -- Native `du` fast-path and lightweight read-only macOS probes (`tmutil`, `simctl`) run as short-lived child processes off the event loop.
import * as NodeChildProcess from "node:child_process";

// Fast host-level signals that a plain directory walk misses or takes too long to compute:
// APFS local snapshots (29 ms), deletable Xcode Simulator runtimes (93 ms), and a low-priority
// native `du -x -k -s` helper for opaque leaf subtrees (node_modules, caches, app bundles).

export interface LocalSnapshots {
  readonly count: number;
  readonly names: ReadonlyArray<string>;
}

export interface SimulatorRuntime {
  readonly id: string;
  readonly name: string;
  readonly bytes: number;
  readonly lastUsedAt: string | null;
  readonly path: string;
  readonly command: string;
}

export type WorktreeCellStatus = "active" | "settled" | "orphan";

const SNAPSHOT_LINE = /^com\.apple\.\S+$/;

/** Parses `tmutil listlocalsnapshots /`. */
export function parseLocalSnapshots(stdout: string): LocalSnapshots {
  const names: Array<string> = [];
  for (const raw of stdout.split(/\r?\n/)) {
    const line = raw.trim();
    if (SNAPSHOT_LINE.test(line)) names.push(line);
  }
  return { count: names.length, names };
}

/** Parses `xcrun simctl runtime list -j`: only deletable runtimes with a known size. */
export function parseSimulatorRuntimes(json: string): ReadonlyArray<SimulatorRuntime> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return [];
  }
  if (typeof parsed !== "object" || parsed === null) return [];
  const runtimes: Array<SimulatorRuntime> = [];
  for (const entry of Object.values(parsed as Record<string, unknown>)) {
    if (typeof entry !== "object" || entry === null) continue;
    const record = entry as Record<string, unknown>;
    if (record.deletable !== true) continue;
    const id = typeof record.identifier === "string" ? record.identifier : "";
    const bytes =
      typeof record.sizeBytes === "number" && Number.isFinite(record.sizeBytes)
        ? record.sizeBytes
        : 0;
    if (id === "" || bytes <= 0) continue;
    const platform =
      typeof record.platformIdentifier === "string"
        ? record.platformIdentifier
            .replace(/^com\.apple\.platform\./, "")
            .replace(/simulator$/i, "")
        : "";
    const version = typeof record.version === "string" ? record.version : "";
    const build = typeof record.build === "string" ? record.build : "";
    const lowerPlatform = platform.toLowerCase();
    const nicePlatform =
      lowerPlatform === "iphoneos" || lowerPlatform === "iphone"
        ? "iOS"
        : lowerPlatform === "watchos" || lowerPlatform === "watch"
          ? "watchOS"
          : lowerPlatform === "appletvos" || lowerPlatform === "appletv"
            ? "tvOS"
            : lowerPlatform === "xros" || lowerPlatform === "xr"
              ? "visionOS"
              : platform || "Simulator";
    const name = `${nicePlatform}${version ? ` ${version}` : ""}${build ? ` (${build})` : ""} runtime`;
    const path =
      typeof record.path === "string" && record.path !== ""
        ? record.path
        : `simctl://runtime/${id}`;
    const lastUsedAt = typeof record.lastUsedAt === "string" ? record.lastUsedAt : null;
    runtimes.push({
      id,
      name,
      bytes,
      lastUsedAt,
      path,
      command: `xcrun simctl runtime delete ${id}`,
    });
  }
  return runtimes.sort((a, b) => b.bytes - a.bytes);
}

function execText(
  file: string,
  args: ReadonlyArray<string>,
  options: { readonly timeoutMs: number; readonly signal?: AbortSignal },
): Promise<string | null> {
  return new Promise((resolve) => {
    if (options.signal?.aborted) {
      resolve(null);
      return;
    }
    const child = NodeChildProcess.execFile(
      file,
      args,
      {
        timeout: options.timeoutMs,
        maxBuffer: 4 * 1024 * 1024,
        signal: options.signal,
      },
      (error, stdout) => {
        // `du` exits 1 when a single unreadable subdir occurs while still printing the total on stdout.
        if (typeof stdout === "string" && stdout.trim() !== "") {
          resolve(stdout);
          return;
        }
        resolve(error ? null : "");
      },
    );
    child.stdin?.end();
  });
}

/** Reads APFS local snapshots on macOS (~30 ms). */
export async function readLocalSnapshots(
  platform: NodeJS.Platform,
  signal?: AbortSignal,
): Promise<LocalSnapshots | null> {
  if (platform !== "darwin") return null;
  const out = await execText("/usr/bin/tmutil", ["listlocalsnapshots", "/"], {
    timeoutMs: 3_000,
    ...(signal === undefined ? {} : { signal }),
  });
  if (out === null) return null;
  return parseLocalSnapshots(out);
}

/** Reads deletable Xcode Simulator runtimes on macOS (~90 ms). */
export async function readSimulatorRuntimes(
  platform: NodeJS.Platform,
  signal?: AbortSignal,
): Promise<ReadonlyArray<SimulatorRuntime>> {
  if (platform !== "darwin") return [];
  const out = await execText("/usr/bin/xcrun", ["simctl", "runtime", "list", "-j"], {
    timeoutMs: 5_000,
    ...(signal === undefined ? {} : { signal }),
  });
  if (out === null) return [];
  return parseSimulatorRuntimes(out);
}

/**
 * Measures one opaque leaf directory in C via low-priority `du -x -k -s`, which is 5–15x faster
 * than per-file `lstat` in Node.js for massive trees like `node_modules`, `Library/pnpm/store`,
 * `/Applications/*.app`, or `DerivedData`. Returns null if unavailable or aborted.
 */
export function makeNativeDuLeaf(platform: NodeJS.Platform) {
  if (platform !== "darwin" && platform !== "linux") return undefined;
  const duBin = platform === "darwin" ? "/usr/bin/du" : "du";
  const niceBin = platform === "darwin" ? "/usr/bin/nice" : "nice";
  let running = 0;
  const maxConcurrent = 4;
  const waiters: Array<() => void> = [];
  const acquire = () =>
    running < maxConcurrent
      ? ((running += 1), Promise.resolve())
      : new Promise<void>((resolve) => waiters.push(resolve));
  const release = () => {
    const next = waiters.shift();
    if (next !== undefined) next();
    else running -= 1;
  };
  return async (path: string, signal?: AbortSignal): Promise<number | null> => {
    if (signal?.aborted) return null;
    await acquire();
    try {
      if (signal?.aborted) return null;
      const out = await execText(niceBin, ["-n", "10", duBin, "-x", "-k", "-s", path], {
        timeoutMs: 45_000,
        ...(signal === undefined ? {} : { signal }),
      });
      if (out === null) return null;
      const kb = Number.parseInt(out.trim().split("\n").at(-1) ?? "", 10);
      return Number.isFinite(kb) && kb >= 0 ? kb * 1024 : null;
    } finally {
      release();
    }
  };
}
