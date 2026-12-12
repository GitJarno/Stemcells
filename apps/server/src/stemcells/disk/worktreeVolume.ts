// oxlint-disable effecttsgo/node-builtin-import -- synchronous POSIX stat checks for volume boundaries.
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

// Volume-boundary guards for worktrees kept on external drives:
// 1. Mount checks distinguish a disconnected drive from an empty or deleted folder.
// 2. Co-located checkout cache and pnpm store paths avoid cross-volume EXDEV copies.

export interface VolumeStatFns {
  readonly statSync: (target: string) => { readonly dev: number };
  readonly lstatSync: (target: string) => { readonly isSymbolicLink: () => boolean };
}

const DEFAULT_STAT_FNS: VolumeStatFns = {
  statSync: (target) => NodeFS.statSync(target),
  lstatSync: (target) => NodeFS.lstatSync(target),
};

/**
 * The volume mount prefix for a path on a removable or secondary drive, or null for startup paths.
 * macOS: `/Volumes/<name>`. Linux: `/media/<user>/<name>`, `/run/media/<user>/<name>`, `/mnt/<name>`.
 */
export function externalVolumeMount(targetPath: string, platform?: NodeJS.Platform): string | null {
  const normalized = NodePath.posix.resolve(targetPath);
  if (platform === undefined || platform === "darwin") {
    if (normalized.startsWith("/Volumes/")) {
      const rest = normalized.slice("/Volumes/".length);
      const slash = rest.indexOf("/");
      const name = slash === -1 ? rest : rest.slice(0, slash);
      if (name !== "" && !name.startsWith(".")) return `/Volumes/${name}`;
      return null;
    }
    if (platform === "darwin") return null;
  }
  if (platform === undefined || platform === "linux") {
    const parts = normalized.split("/").filter(Boolean);
    if (parts[0] === "mnt" && parts.length >= 2 && !parts[1]!.startsWith(".")) {
      return `/mnt/${parts[1]!}`;
    }
    if (parts[0] === "media" && parts.length >= 3 && !parts[2]!.startsWith(".")) {
      return `/media/${parts[1]!}/${parts[2]!}`;
    }
    if (
      parts[0] === "run" &&
      parts[1] === "media" &&
      parts.length >= 4 &&
      !parts[3]!.startsWith(".")
    ) {
      return `/run/media/${parts[2]!}/${parts[3]!}`;
    }
  }
  return null;
}

/** Human-readable name of an external volume mount (its last path segment). */
function volumeNameOf(mount: string): string {
  const slash = mount.lastIndexOf("/");
  return slash === -1 ? mount : mount.slice(slash + 1);
}

/**
 * Whether `mount` is currently backed by a mounted volume rather than missing or a stale directory
 * left on the parent volume. Symlinks (such as `/Volumes/Macintosh HD -> /`) count as mounted.
 */
export function isVolumeMounted(mount: string, fns: VolumeStatFns = DEFAULT_STAT_FNS): boolean {
  try {
    const lstat = fns.lstatSync(mount);
    if (lstat.isSymbolicLink()) return true;
    const mountStat = fns.statSync(mount);
    const parent = NodePath.dirname(mount);
    if (parent === mount) return true;
    const parentStat = fns.statSync(parent);
    return mountStat.dev !== parentStat.dev;
  } catch {
    return false;
  }
}

/**
 * Falls back to `defaultDir` when a configured external worktrees directory sits on a drive that
 * is not currently mounted, so creating a new Cell still succeeds when a laptop is undocked.
 */
export function fallbackIfUnmountedVolume(
  resolvedPath: string,
  defaultDir: string,
  options?: {
    readonly platform?: NodeJS.Platform;
    readonly fns?: VolumeStatFns;
  },
): string {
  const mount = externalVolumeMount(resolvedPath, options?.platform);
  if (mount === null) return resolvedPath;
  return isVolumeMounted(mount, options?.fns) ? resolvedPath : defaultDir;
}

/**
 * Clear message when an existing worktree sits on a drive that is not currently mounted, or null
 * when the worktree is on the startup drive or its external drive is connected.
 */
export function disconnectedVolumeMessage(
  worktreePath: string,
  options?: {
    readonly platform?: NodeJS.Platform;
    readonly fns?: VolumeStatFns;
  },
): string | null {
  const mount = externalVolumeMount(worktreePath, options?.platform);
  if (mount === null) return null;
  if (isVolumeMounted(mount, options?.fns)) return null;
  return `The drive "${volumeNameOf(mount)}" isn't connected. Plug it in to continue this worktree.`;
}

function nearestDevice(target: string, fns: VolumeStatFns): number | null {
  let current = NodePath.resolve(target);
  while (true) {
    try {
      return fns.statSync(current).dev;
    } catch {
      const parent = NodePath.dirname(current);
      if (parent === current) return null;
      current = parent;
    }
  }
}

/**
 * Resolves the checkout cache root for `worktreePath`. Returns `defaultCacheDir` when the worktree
 * shares its volume; otherwise places `.t3-checkout-cache` under the worktree's managed root so
 * APFS `clonefile(2)` still runs within one volume without EXDEV.
 */
export function checkoutCacheDirForWorktree(
  worktreePath: string,
  defaultCacheDir: string,
  fns: VolumeStatFns = DEFAULT_STAT_FNS,
): string {
  const defaultDev = nearestDevice(defaultCacheDir, fns);
  const worktreeParent = NodePath.dirname(NodePath.resolve(worktreePath));
  const worktreeDev = nearestDevice(worktreeParent, fns);
  if (defaultDev === null || worktreeDev === null || defaultDev === worktreeDev) {
    return defaultCacheDir;
  }
  // Managed worktrees sit at `<worktreesRoot>/<repoName>/<branchHash>`.
  const worktreesRoot = NodePath.dirname(worktreeParent);
  const rootDev = nearestDevice(worktreesRoot, fns);
  if (rootDev !== worktreeDev) return defaultCacheDir;
  return NodePath.join(worktreesRoot, ".t3-checkout-cache");
}

/**
 * Sibling pnpm store path on the external volume that holds `worktreePath`, or null when the
 * worktree shares the home directory's filesystem or isn't on an external volume.
 */
export function coLocatedPnpmStoreDir(
  worktreePath: string,
  options?: {
    readonly homeDir?: string;
    readonly platform?: NodeJS.Platform;
    readonly fns?: VolumeStatFns;
  },
): string | null {
  const resolved = NodePath.resolve(worktreePath);
  const mount = externalVolumeMount(resolved, options?.platform);
  if (mount === null) return null;
  const fns = options?.fns ?? DEFAULT_STAT_FNS;
  const homeDir = options?.homeDir ?? NodeOS.homedir();
  const homeDev = nearestDevice(homeDir, fns);
  const worktreeDev = nearestDevice(resolved, fns);
  if (homeDev === null || worktreeDev === null || homeDev === worktreeDev) {
    return null;
  }
  const worktreesRoot = NodePath.dirname(NodePath.dirname(resolved));
  const rootDev = nearestDevice(worktreesRoot, fns);
  if (rootDev !== worktreeDev) return null;
  return NodePath.basename(worktreesRoot) === "worktrees"
    ? NodePath.join(NodePath.dirname(worktreesRoot), "pnpm-store")
    : NodePath.join(worktreesRoot, ".pnpm-store");
}

/**
 * Environment overrides for setup scripts in external-drive worktrees: points pnpm at a store on
 * the same volume so installs use copy-on-write / hardlinks instead of full copies. Respects any
 * store directory the user already set in the environment.
 */
export function externalWorktreeScriptEnv(
  worktreePath: string,
  options?: {
    readonly existingEnv?: NodeJS.ProcessEnv;
    readonly homeDir?: string;
    readonly platform?: NodeJS.Platform;
    readonly fns?: VolumeStatFns;
  },
): Readonly<Record<string, string>> {
  const existing = options?.existingEnv ?? process.env;
  if (existing.pnpm_config_store_dir?.trim() || existing.npm_config_store_dir?.trim()) {
    return {};
  }
  const storeDir = coLocatedPnpmStoreDir(worktreePath, options);
  return storeDir === null ? {} : { pnpm_config_store_dir: storeDir };
}
