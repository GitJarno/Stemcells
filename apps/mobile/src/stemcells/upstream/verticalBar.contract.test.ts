// @effect-diagnostics nodeBuiltinImport:off - reads upstream's files: Node can't load React Native.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

import { describe, expect, it } from "vite-plus/test";

/**
 * Contract: T3 widens a screen's scroll view under the Duo's vertical bar, only on the bar's side
 * and by the safe area its column pads away (`edge/railBleed.ts`). If this fails after a sync, a
 * veil no longer matches the page under it: blur what the page now reaches, and nothing more.
 */
describe("T3's scroll view under the Duo's bar", () => {
  const here = NodePath.dirname(NodeURL.fileURLToPath(import.meta.url));
  const read = (path: string) => NodeFS.readFileSync(NodePath.resolve(here, path), "utf8");

  it("wraps every header scroll view in the bleed", () => {
    expect(read("../../native/NativeScrollViewMarker.tsx")).toMatch(
      /ScrollEdgeBleed \? <ScrollEdgeBleed style=\{props\.style\}>\{marker\}<\/ScrollEdgeBleed>/,
    );
  });

  it("bleeds by the bar's side of the safe area alone", () => {
    const bleed = read("../../../modules/t3-native-controls/ios/T3ScrollEdgeBleedView.swift");
    expect(bleed).toContain(
      "let inset = side == .left ? view.safeAreaInsets.left : view.safeAreaInsets.right",
    );
    expect(bleed).toContain("switch traits.verticalBarEdge");
  });
});
