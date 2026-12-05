import { describe, expect, it } from "vite-plus/test";

import type { WorkspaceSearchMode } from "../../features/layout/workspace/workspace-tabs-state";
import { footBar } from "../home/footSearch";
import { homeFoot } from "./homeFoot";

// The folded Duo's outer screen: the rail on the right, its lowest group ending 24 points up.
const folded = {
  width: 466,
  height: 678,
  hasHinge: true,
  horizontalSizeClass: "compact",
  verticalBarEdge: "right",
  safeArea: { top: 0, bottom: 20, left: 0, right: 84 },
  reservedRegions: [],
  bottomBarInset: 24,
} as const;

// The open Duo's home column beside a chat: the rail on the left, the same lowest group.
const open = {
  ...folded,
  width: 932,
  horizontalSizeClass: "regular",
  verticalBarEdge: "left",
  safeArea: { top: 0, bottom: 20, left: 84, right: 0 },
} as const;

const duoFoot = (
  posture: "duo-folded" | "duo-unfolded",
  searchMode: WorkspaceSearchMode,
  keyboardHeight = 0,
) => {
  const metrics = posture === "duo-folded" ? folded : open;
  return homeFoot({
    deviceType: posture,
    insetsBottom: 20,
    column: metrics,
    root: metrics,
    searchMode,
    bottomClearance: Math.max(20, keyboardHeight) + 16,
    sidebarPicker: false,
    compactTabs: false,
    duoBar: 24,
    keyboardHeight,
    composerGutter: 6,
    bar: footBar(true, { searchMode, query: "" }),
    tabBar: undefined,
  });
};

describe.each(["duo-folded", "duo-unfolded"] as const)(
  "the home's one bar on the %s",
  (posture) => {
    it("rests with the search's button level with the rail's lowest group, the pill centred on it", () => {
      expect(duoFoot(posture, "resting")).toMatchObject({ rest: 28, pill: 28, hits: 0 });
    });

    it("gives its place to the search field, which the list's hits end above", () => {
      expect(duoFoot(posture, "active")).toMatchObject({ rest: 80, above: 64, hits: 88 });
      expect(duoFoot(posture, "active", 300)).toMatchObject({ pill: 364, hits: 372 });
    });

    it("stands level with the composer's foot over another field's keyboard", () => {
      expect(duoFoot(posture, "resting", 300)).toMatchObject({ rest: 28, pill: 306 });
    });

    it("comes back at rest once an empty field is let go", () => {
      expect(duoFoot(posture, "expanded")).toMatchObject({ rest: 28, pill: 28, hits: 0 });
    });
  },
);

describe("T3's notice, which our lift moves from where T3 stands it", () => {
  it("stands at the rail's foot on the folded Duo at rest, and over the search's place on the open one", () => {
    expect(duoFoot("duo-folded", "resting").notice).toBe(24);
    expect(duoFoot("duo-unfolded", "resting").notice).toBe(80);
  });
});

describe("the stages' pill over the tab bar at a side column's foot", () => {
  // The open Duo upright: no rail, T3's tab bar at the column's foot, 62 points tall from 21 up.
  const upright = { ...open, verticalBarEdge: "none" } as const;
  const sideFoot = (keyboardHeight = 0) =>
    homeFoot({
      deviceType: "duo-unfolded",
      insetsBottom: 20,
      column: upright,
      root: upright,
      searchMode: "resting",
      bottomClearance: Math.max(20 + 64, keyboardHeight) + 16,
      sidebarPicker: true,
      compactTabs: false,
      duoBar: 24,
      keyboardHeight,
      composerGutter: 6,
      bar: "none",
      tabBar: 83,
    });

  it("rests one gap over the bar, as the cards rest over the pill", () => {
    expect(sideFoot()).toMatchObject({ rest: 91, pill: 91 });
  });

  it("still rides a keyboard up past the bar", () => {
    expect(sideFoot(300).pill).toBe(306);
  });
});
