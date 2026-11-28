// @effect-diagnostics nodeBuiltinImport:off - reads upstream's files: Node can't load React Native.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

import { describe, expect, it } from "vite-plus/test";

/**
 * Contract: on the Duo a bar's item rides the side rail unless it asks to stay over the page. The
 * Code menu asks (`substitutes/AppBar.tsx`).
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
});
