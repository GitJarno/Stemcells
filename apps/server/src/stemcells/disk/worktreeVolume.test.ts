import { describe, expect, it } from "vite-plus/test";

import {
  checkoutCacheDirForWorktree,
  coLocatedPnpmStoreDir,
  disconnectedVolumeMessage,
  externalVolumeMount,
  externalWorktreeScriptEnv,
  fallbackIfUnmountedVolume,
  isVolumeMounted,
  type VolumeStatFns,
} from "./worktreeVolume.ts";

function fakeStats(
  devs: Readonly<Record<string, { readonly dev: number; readonly symlink?: boolean }>>,
): VolumeStatFns {
  return {
    statSync: (target) => {
      const entry = devs[target];
      if (entry === undefined) throw Object.assign(new Error("ENOENT"), { code: "ENOENT" });
      return { dev: entry.dev };
    },
    lstatSync: (target) => {
      const entry = devs[target];
      if (entry === undefined) throw Object.assign(new Error("ENOENT"), { code: "ENOENT" });
      return { isSymbolicLink: () => entry.symlink === true };
    },
  };
}

describe("externalVolumeMount", () => {
  it("extracts macOS /Volumes/<name> mounts and ignores startup or hidden mounts", () => {
    expect(externalVolumeMount("/Volumes/External/Stemcells/id/worktrees", "darwin")).toBe(
      "/Volumes/External",
    );
    expect(externalVolumeMount("/Volumes/My Drive/worktrees", "darwin")).toBe("/Volumes/My Drive");
    expect(externalVolumeMount("/Volumes/.timemachine/data", "darwin")).toBeNull();
    expect(externalVolumeMount("/Users/person/.stemcells/worktrees", "darwin")).toBeNull();
  });

  it("extracts Linux removable mounts", () => {
    expect(externalVolumeMount("/media/person/External/worktrees", "linux")).toBe(
      "/media/person/External",
    );
    expect(externalVolumeMount("/run/media/person/External/worktrees", "linux")).toBe(
      "/run/media/person/External",
    );
    expect(externalVolumeMount("/mnt/fast/worktrees", "linux")).toBe("/mnt/fast");
    expect(externalVolumeMount("/home/person/worktrees", "linux")).toBeNull();
  });
});

describe("mount detection and fallback", () => {
  it("distinguishes mounted volumes, missing mounts, stale parent dirs, and startup symlinks", () => {
    const fns = fakeStats({
      "/Volumes": { dev: 1 },
      "/Volumes/External": { dev: 2 },
      "/Volumes/StaleDir": { dev: 1 },
      "/Volumes/Macintosh HD": { dev: 1, symlink: true },
    });
    expect(isVolumeMounted("/Volumes/External", fns)).toBe(true);
    expect(isVolumeMounted("/Volumes/Missing", fns)).toBe(false);
    expect(isVolumeMounted("/Volumes/StaleDir", fns)).toBe(false);
    expect(isVolumeMounted("/Volumes/Macintosh HD", fns)).toBe(true);
  });

  it("falls back to defaultDir only when an external volume is unmounted", () => {
    const fns = fakeStats({
      "/Volumes": { dev: 1 },
      "/Volumes/External": { dev: 2 },
    });
    expect(
      fallbackIfUnmountedVolume("/Volumes/External/Stemcells/m/worktrees", "/home/.stemcells/wt", {
        platform: "darwin",
        fns,
      }),
    ).toBe("/Volumes/External/Stemcells/m/worktrees");
    expect(
      fallbackIfUnmountedVolume("/Volumes/Unplugged/Stemcells/m/worktrees", "/home/.stemcells/wt", {
        platform: "darwin",
        fns,
      }),
    ).toBe("/home/.stemcells/wt");
    expect(
      fallbackIfUnmountedVolume("/Users/person/custom-wt", "/home/.stemcells/wt", {
        platform: "darwin",
        fns,
      }),
    ).toBe("/Users/person/custom-wt");
  });

  it("reports a clear message when an existing worktree sits on an unplugged drive", () => {
    const fns = fakeStats({
      "/Volumes": { dev: 1 },
      "/Volumes/External": { dev: 2 },
    });
    expect(
      disconnectedVolumeMessage("/Volumes/External/worktrees/repo/branch", {
        platform: "darwin",
        fns,
      }),
    ).toBeNull();
    expect(
      disconnectedVolumeMessage("/Volumes/Offline SSD/worktrees/repo/branch", {
        platform: "darwin",
        fns,
      }),
    ).toBe('The drive "Offline SSD" isn\'t connected. Plug it in to continue this worktree.');
    expect(
      disconnectedVolumeMessage("/Users/person/.stemcells/worktrees/repo/branch", {
        platform: "darwin",
        fns,
      }),
    ).toBeNull();
  });
});

describe("co-located checkout cache and pnpm store", () => {
  it("moves the checkout cache onto the worktree's volume when devices differ", () => {
    const fns = fakeStats({
      "/Users/person/.stemcells/caches/worktree-checkouts": { dev: 1 },
      "/Users/person/.stemcells/worktrees/repo": { dev: 1 },
      "/Volumes/External/Stemcells/m/worktrees": { dev: 2 },
      "/Volumes/External/Stemcells/m/worktrees/repo": { dev: 2 },
    });
    expect(
      checkoutCacheDirForWorktree(
        "/Users/person/.stemcells/worktrees/repo/wt-1",
        "/Users/person/.stemcells/caches/worktree-checkouts",
        fns,
      ),
    ).toBe("/Users/person/.stemcells/caches/worktree-checkouts");
    expect(
      checkoutCacheDirForWorktree(
        "/Volumes/External/Stemcells/m/worktrees/repo/wt-1",
        "/Users/person/.stemcells/caches/worktree-checkouts",
        fns,
      ),
    ).toBe("/Volumes/External/Stemcells/m/worktrees/.t3-checkout-cache");
  });

  it("sets pnpm_config_store_dir on the external volume unless already configured", () => {
    const fns = fakeStats({
      "/Users/person": { dev: 1 },
      "/Users/person/.stemcells/worktrees/repo/wt-1": { dev: 1 },
      "/Volumes/External/Stemcells/m/worktrees": { dev: 2 },
      "/Volumes/External/Stemcells/m/worktrees/repo/wt-1": { dev: 2 },
      "/Volumes/External/custom-wt": { dev: 2 },
      "/Volumes/External/custom-wt/repo/wt-1": { dev: 2 },
    });
    expect(
      coLocatedPnpmStoreDir("/Volumes/External/Stemcells/m/worktrees/repo/wt-1", {
        homeDir: "/Users/person",
        platform: "darwin",
        fns,
      }),
    ).toBe("/Volumes/External/Stemcells/m/pnpm-store");
    expect(
      coLocatedPnpmStoreDir("/Volumes/External/custom-wt/repo/wt-1", {
        homeDir: "/Users/person",
        platform: "darwin",
        fns,
      }),
    ).toBe("/Volumes/External/custom-wt/.pnpm-store");
    expect(
      externalWorktreeScriptEnv("/Volumes/External/Stemcells/m/worktrees/repo/wt-1", {
        existingEnv: {},
        homeDir: "/Users/person",
        platform: "darwin",
        fns,
      }),
    ).toEqual({ pnpm_config_store_dir: "/Volumes/External/Stemcells/m/pnpm-store" });
    expect(
      externalWorktreeScriptEnv("/Volumes/External/Stemcells/m/worktrees/repo/wt-1", {
        existingEnv: { pnpm_config_store_dir: "/custom/store" },
        homeDir: "/Users/person",
        platform: "darwin",
        fns,
      }),
    ).toEqual({});
    expect(
      externalWorktreeScriptEnv("/Users/person/.stemcells/worktrees/repo/wt-1", {
        existingEnv: {},
        homeDir: "/Users/person",
        platform: "darwin",
        fns,
      }),
    ).toEqual({});
  });
});
