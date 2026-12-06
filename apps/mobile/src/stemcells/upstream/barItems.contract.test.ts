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

  // `composeInBar` (`chat/header.ts`) stands the New Cell button after the capsule on the open Duo
  // with no vertical bar; a button it misses lands on the Cell's name.
  it("gives the open Duo's chats, not a draft, a New Cell button after their bar's other items", () => {
    const columns = read("features/layout/createWorkspaceStackNavigator.ios.tsx");
    expect(columns).toContain(
      'const detailCompose = deviceType === "duo-unfolded" ? compose?.onPress : undefined;',
    );
    expect(columns).toContain(
      "onCompose={isNewTaskRoute(descriptor.route) ? undefined : props.onCompose}",
    );
    expect(columns).toMatch(/const isNewTaskRoute = [^;]*"draft" in route\.params/);
    const header = read("native/V5StackHeader.ios.tsx");
    const compose = header.slice(header.indexOf("if (props.onCompose) {"));
    expect(compose).toMatch(
      /^if \(props\.onCompose\) \{\s+const compose: HeaderItem = \{\s+type: "item",\s+id: "workspace-compose",\s+title: [^,]+,\s+icon: [^}]+\},\s+onPress: props\.onCompose,\s+\};\s+if \(trailing\.length\)\s+trailing\.push\(\{ type: "spacer", id: "compose-group", sizing: "fixed", width: 8 \}\);\s+trailing\.push\(compose\);/,
    );
  });
});
