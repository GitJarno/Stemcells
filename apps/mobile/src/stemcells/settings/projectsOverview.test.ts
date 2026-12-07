import { describe, expect, it } from "vite-plus/test";

import {
  formatProjectCheckoutSubtitle,
  partitionSettingsProjects,
  type SettingsProjectGroup,
  type SettingsProjectMember,
} from "./projectsOverview";

function makeGroup(
  key: string,
  label: string,
  members: ReadonlyArray<SettingsProjectMember>,
  options?: { readonly pinned?: boolean; readonly archived?: boolean },
): SettingsProjectGroup<SettingsProjectMember> {
  return {
    key,
    label,
    pinned: options?.pinned ?? false,
    archived: options?.archived ?? false,
    representative: members[0]!,
    members: members.map((project) => ({ project })),
  };
}

describe("Settings › Projects inline project list", () => {
  it("formats a single checkout as its workspace path and multiple checkouts as a count", () => {
    expect(formatProjectCheckoutSubtitle([{ workspaceRoot: "/work/alpha" }])).toBe("/work/alpha");
    expect(
      formatProjectCheckoutSubtitle([
        { workspaceRoot: "/work/alpha" },
        { workspaceRoot: "/remote/alpha" },
      ]),
    ).toBe("2 checkouts");
    expect(formatProjectCheckoutSubtitle([])).toBe("");
  });

  it("places pinned active projects first, separates archived projects, and filters by selected environments", () => {
    const groups = [
      makeGroup("beta", "Beta", [{ environmentId: "env-a", workspaceRoot: "/work/beta" }]),
      makeGroup("gamma", "Gamma", [{ environmentId: "env-a", workspaceRoot: "/work/gamma" }], {
        archived: true,
      }),
      makeGroup(
        "alpha",
        "Alpha",
        [
          { environmentId: "env-a", workspaceRoot: "/work/alpha" },
          { environmentId: "env-b", workspaceRoot: "/remote/alpha" },
        ],
        { pinned: true },
      ),
      makeGroup("delta", "Delta", [{ environmentId: "env-b", workspaceRoot: "/remote/delta" }]),
    ];

    const allEnvs = partitionSettingsProjects(groups, new Set(["env-a", "env-b"]));
    expect(allEnvs.active.map((row) => [row.key, row.subtitle])).toEqual([
      ["alpha", "2 checkouts"],
      ["beta", "/work/beta"],
      ["delta", "/remote/delta"],
    ]);
    expect(allEnvs.archived.map((row) => [row.key, row.subtitle])).toEqual([
      ["gamma", "/work/gamma"],
    ]);

    const onlyEnvB = partitionSettingsProjects(groups, new Set(["env-b"]));
    expect(
      onlyEnvB.active.map((row) => [row.key, row.representative.workspaceRoot, row.subtitle]),
    ).toEqual([
      ["alpha", "/remote/alpha", "/remote/alpha"],
      ["delta", "/remote/delta", "/remote/delta"],
    ]);
    expect(onlyEnvB.archived).toEqual([]);
  });

  it("returns empty sections when no connected environments are selected", () => {
    const groups = [
      makeGroup("alpha", "Alpha", [{ environmentId: "env-a", workspaceRoot: "/work/alpha" }]),
    ];
    expect(partitionSettingsProjects(groups, new Set())).toEqual({ active: [], archived: [] });
  });
});
