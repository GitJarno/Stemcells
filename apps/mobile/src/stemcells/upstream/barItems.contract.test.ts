// @effect-diagnostics nodeBuiltinImport:off - reads upstream's files: Node can't load React Native.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

import { describe, expect, it } from "vite-plus/test";

/**
 * Contract: on the Duo a bar's item rides the side rail unless it asks to stay over the page. The
 * Code menu asks (`substitutes/AppBar.tsx`); the workspace's New Cell button doesn't.
 */
describe("what stays in a chat's bar on the Duo", () => {
  const here = NodePath.dirname(NodeURL.fileURLToPath(import.meta.url));
  const read = (file: string) => NodeFS.readFileSync(NodePath.resolve(here, "../..", file), "utf8");

  it("leaves in the bar the items that ask to stay over the page", () => {
    // The Code menu asks through the element the bar is handed; the sidebar button asks itself.
    const toolbar = read("native/NativeHeaderToolbar.tsx");
    const menu = toolbar.slice(
      toolbar.indexOf(
        'typeName === "NativeHeaderToolbarMenu") {\n    return {\n      type: "menu"',
      ),
    );
    expect(menu).toContain("axisBehavior: child.props.axisBehavior");
    expect(read("components/ui/AppBar.tsx")).toContain(
      'axisBehavior={usesNativeWorkspaceColumns ? "horizontalOnly" : undefined}',
    );
  });

  // A seam (`seams/mobile.md`): taken away while a new chat is open, the button left its spot on
  // the folded Duo's rail empty through the push and the pop, instead of turning into Back.
  it("keeps the folded home's New Cell button in its bar while a new chat is open", () => {
    expect(read("features/layout/workspace/WorkspaceToolbar.tsx")).toContain(
      'const nativeToolbarCompose = deviceType === "duo-folded" && compose !== null;',
    );
  });

  // Upstream moved the open Duo's compose button to the sidebar; detail bars carry no compose
  // item. If upstream puts it back in the detail bar, `glassStart` (`chat/header.ts`) needs to
  // reserve room for it again.
  it("puts no compose button in a detail column's bar on the open Duo", () => {
    const columns = read("features/layout/createWorkspaceStackNavigator.ios.tsx");
    const header = read("native/V5StackHeader.ios.tsx");
    expect(columns).not.toContain("onCompose");
    expect(header).not.toContain("props.onCompose");
  });
});
