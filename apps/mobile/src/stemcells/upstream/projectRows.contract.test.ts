// @effect-diagnostics nodeBuiltinImport:off - reads the phone's sources.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

import { describe, expect, it } from "vite-plus/test";

import { filterProjectScopes } from "../../features/threads/new-task-project-selection";

/**
 * Contract: the new chat's project list names each project and ends its row with ours, how many
 * of its Cells are awake and when it was last used, on iOS and Android, where T3's row showed its
 * workspace's path (`stemcells/seams/mobile.md`); its search still finds a project by its path.
 * If this fails after a sync, upstream rewrote the row: put the seam back on top.
 */

const here = NodePath.dirname(NodeURL.fileURLToPath(import.meta.url));
const screen = NodeFS.readFileSync(
  NodePath.resolve(here, "../../features/threads/NewTaskRouteScreen.tsx"),
  "utf8",
);
const rows = screen.slice(screen.indexOf("{visibleScopes.map("));

describe("a project's row in the phone's new chat list", () => {
  it("ends with ours on Android, chevron and all, and shows no path", () => {
    expect(rows).toMatch(
      /<NavigationRow[^>]*?title=\{scope\.title\}\s*trailing=\{\s*<Stemcells\.ProjectRowEnd\s+scope=\{scope\}\s+chevron=\{reservedDestinationProject === null\}\s*\/>\s*\}/,
    );
    expect(rows).not.toMatch(/subtitle/);
  });

  it("ends with ours on iOS, before T3's chevron, under no line of its own", () => {
    expect(rows).toMatch(
      /\{scope\.title\}\s*<\/Text>\s*<\/View>\s*<Stemcells\.ProjectRowEnd scope=\{scope\} \/>\s*<SymbolView\s+name="chevron\.right"/,
    );
    expect(rows).not.toContain("selectionTarget.workspaceRoot");
  });

  it("wires the top-right view toggle and default project grid ahead of the list", () => {
    expect(screen).toContain("const trailing = Stemcells.useProjectPickerTrailing();");
    expect(screen).toMatch(/<AppBar[\s\S]*?trailing=\{trailing\}/);
    expect(screen).toContain("const projectPickerGrid = Stemcells.useProjectPickerGrid({");
    expect(screen).toContain(") : projectPickerGrid !== null ? (");
  });

  it("still finds a project by a folder in its path", () => {
    const website = {
      title: "Website",
      projects: [{ title: "Website", workspaceRoot: "/home/person/projects/website" }],
    } as unknown as Parameters<typeof filterProjectScopes>[0][number];
    expect(filterProjectScopes([website], "projects/web")).toEqual([website]);
  });
});
