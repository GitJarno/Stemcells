// Seam adapter for upstream's worktree directory, restore, checkout cache, and setup script runner.
// Keeps upstream files untouched beyond a single import and call each.

export {
  checkoutCacheDirForWorktree,
  disconnectedVolumeMessage,
  externalWorktreeScriptEnv,
  fallbackIfUnmountedVolume,
} from "../disk/worktreeVolume.ts";
