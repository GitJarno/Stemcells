// @effect-diagnostics nodeBuiltinImport:off - reads upstream's files: Node can't load React Native.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

import { describe, expect, it } from "vite-plus/test";

/**
 * Contract: the Duo's one-bar foot (`home/footSearch.ts`) opens T3's search through the toolbar's
 * `focusSearch`, where T3 stands the field as its `bottomSearch`, mounted holding the keyboard.
 * A failure after a sync: our button may open nothing, or the field stand under the stages.
 */
describe("T3's search at the Duo's foot", () => {
  const here = NodePath.dirname(NodeURL.fileURLToPath(import.meta.url));
  const toolbar = NodeFS.readFileSync(
    NodePath.resolve(here, "../../features/layout/workspace/WorkspaceToolbar.tsx"),
    "utf8",
  );

  it("opens from anywhere through the toolbar's own command, entering search on the Duo", () => {
    expect(toolbar).toContain('useHardwareKeyboardCommand("focusSearch", focusSearch);');
    expect(toolbar).toContain("if (duoSearch || !NATIVE_LIQUID_GLASS_SUPPORTED) enterSearch();");
    expect(toolbar).toContain('autoFocus: tab.searchMode === "active",');
  });

  it("stands at the foot on a Duo beside its rail, in the bottom toolbar's slot", () => {
    expect(toolbar).toContain('const bottomSearch = duoSearch && sidebarTabs !== "picker";');
    expect(toolbar).toContain("{bottomSearch && searchVisible ? <Toolbar.SearchBarSlot /> : null}");
  });

  it("is closed by UIKit's own button, which the rail's button no longer stands in for", () => {
    expect(toolbar).toContain("cancelButtonHidden: foldedSearch,");
    expect(toolbar).toContain("onCancelButtonPress: cancelSearch,");
  });
});
