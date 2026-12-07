import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

import { describe, expect, it } from "vite-plus/test";

/**
 * Contract: Settings › Projects renders our inline project picker when no project is chosen,
 * shows a one-tap return button while inspecting a project, and returns to the list after removal.
 */
const here = NodePath.dirname(NodeURL.fileURLToPath(import.meta.url));
const source = (relativePath: string) =>
  NodeFS.readFileSync(NodePath.join(here, relativePath), "utf8");

describe("Settings › Projects inline list seam", () => {
  it("reads selectableProjectGroups and selectProject from upstream's settings environment filter", () => {
    const filter = source("../../features/settings/settings-environment-filter.tsx");
    expect(filter).toContain("selectableProjectGroups,");
    expect(filter).toContain("selectProject,");
  });

  it("mounts our inline list, return button, and stays on Projects after project removal", () => {
    const screen = source("../../features/settings/SettingsProjectOverviewRouteScreen.tsx");
    expect(screen).toContain(
      'import * as Stemcells from "../../stemcells/upstream/seams/SettingsProjectOverviewRouteScreen";',
    );
    expect(screen).toContain("<Stemcells.ProjectsOverviewList");
    expect(screen).toContain("<Stemcells.AllProjectsButton onPress={() => selectProject(null)} />");
    expect(screen).not.toContain("leaveSettingsPage");
  });
});
