// @effect-diagnostics nodeBuiltinImport:off - reads upstream's file: Node can't load React Native.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

import { describe, expect, it } from "vite-plus/test";

/**
 * Contract: T3's card sheet shows a grabber and opens at half height, its title in a bar with a
 * close button (`limits/PlanSheet.tsx`, `machines/MachinesSheet.tsx`). If this fails after a sync,
 * our cards reach the top of the screen or lose the grabber that says they can be dragged away:
 * present them as T3's own cards now are.
 */
describe("T3's card sheet", () => {
  const here = NodePath.dirname(NodeURL.fileURLToPath(import.meta.url));
  const source = NodeFS.readFileSync(
    NodePath.resolve(here, "../../components/ui/Sheet.tsx"),
    "utf8",
  );

  it("shows a grabber and opens at half height, its title and close button in a bar", () => {
    expect(source).toContain("prefersGrabberVisible");
    expect(source).toMatch(/detents=\{formSheetDetents\(0\.5\b/);
    expect(source).toContain("title={props.title}");
    expect(source).toContain('name: "xmark"');
  });
});
