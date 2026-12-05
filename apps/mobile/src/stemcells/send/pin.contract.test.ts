// @effect-diagnostics nodeBuiltinImport:off - reads the list's build and upstream's feed: Node can't load React Native.
import * as NodeFS from "node:fs";
import * as NodeModule from "node:module";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

import { describe, expect, it } from "vite-plus/test";

/**
 * Contract: a sent message stands at the top of its chat (`pin.ts`) on what the feed's list and
 * upstream's feed do today. A failure after a sync or a new version of the list: the message
 * lands low, the feed twitches as its reply's rows come in, or it flashes blank.
 */
describe("what the pin takes from the list and the feed", () => {
  const here = NodePath.dirname(NodeURL.fileURLToPath(import.meta.url));
  const require = NodeModule.createRequire(import.meta.url);
  const library = NodePath.dirname(require.resolve("@legendapp/list/keyboard"));
  const core = NodeFS.readFileSync(NodePath.join(library, "react-native.js"), "utf8");
  const keyboard = NodeFS.readFileSync(NodePath.join(library, "keyboard.js"), "utf8");
  const feed = NodeFS.readFileSync(
    NodePath.resolve(here, "../../features/threads/ThreadFeed.tsx"),
    "utf8",
  );

  it("keeps room under any row it is told to, showing at most so much of a tall one", () => {
    for (const name of ["anchorIndex", "anchorOffset", "anchorMaxSize", "onSizeChanged"])
      expect(core).toContain(name);
  });

  it("takes its end inset through its handle, where a stale report is kept from it", () => {
    for (const name of ["reportContentInset", "reportContentInsetForScrollInternal"]) {
      expect(core).toContain(name);
      expect(keyboard).toContain(name);
    }
  });

  it("says where it stands: its rows' views, how far its end is, and when it places them", () => {
    for (const name of [
      "elementAtIndex",
      "distanceFromEnd",
      "isFollowingEnd",
      "lastPositionUpdate",
      "scrollToOffset",
    ])
      expect(core).toContain(name);
  });

  it("sizes a row it hasn't drawn by its kind's average, so new rows are kinds of their own", () => {
    expect(core).toContain("averageSizes[itemType]");
  });

  it("is handed the bar's height as the scroll indicator's inset, and each row's kind", () => {
    expect(feed).toContain("scrollIndicatorInsets={{ top: anchorTopInset");
    expect(feed).toContain("getItemType=");
    expect(feed).toContain("dataKey={feedThreadKey}");
  });
});
