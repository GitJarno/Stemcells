import { describe, expect, it } from "vite-plus/test";

import { config } from "../upstream/appConfig";
import { withSealedPush } from "./sealedPush";

/**
 * Contract: the phone's build carries the notification extension that opens sealed pushes
 * (`sealedPush.ts`), keyed to the app's own keychain group, which upstream's config sets.
 */
describe("the phone's build config for sealed pushes", () => {
  it("adds the extension's files and target to the iOS project", () => {
    expect(config.ios?.entitlements?.["keychain-access-groups"]).toHaveLength(1);
    // Expo's type leaves out the mods its plugins chain onto the config.
    const { mods } = config as { readonly mods?: { readonly ios?: object } };
    expect(Object.keys(mods?.ios ?? {})).toEqual(
      expect.arrayContaining(["dangerous", "xcodeproj"]),
    );
  });

  it("leaves a Personal Team build, which has no push, without it", () => {
    const bare = { name: "Cells", slug: "cells", ios: { bundleIdentifier: "com.example.cells" } };
    process.env.T3CODE_IOS_PERSONAL_TEAM = "1";
    try {
      expect(withSealedPush(bare)).toBe(bare);
    } finally {
      delete process.env.T3CODE_IOS_PERSONAL_TEAM;
    }
    expect(() => withSealedPush(bare)).toThrow(/keychain group/);
  });
});
