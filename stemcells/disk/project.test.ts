import { describe, expect, it } from "vite-plus/test";

import {
  DISK_PROJECT,
  DISK_PROJECT_ICON,
  diskProjectFolder,
  openDiskProject,
  pickReadyDiskModel,
  type DiskProjectMachine,
  type ReadyProviderCandidate,
} from "./project.ts";

interface Project {
  readonly id: string;
  readonly title: string;
  readonly workspaceRoot: string;
}

const ROOT = "/home/cells/.stemcells/projects";

function machine(projects: Project[], fails: { create?: boolean; write?: boolean } = {}) {
  const calls: Array<readonly [string, ...unknown[]]> = [];
  const commands: DiskProjectMachine<string, Project> = {
    projectIn: (folder) => projects.find((project) => project.workspaceRoot === folder) ?? null,
    create: async (input) => {
      calls.push(["create", input]);
      if (fails.create) return null;
      projects.push({ id: "made", title: input.title, workspaceRoot: input.workspaceRoot });
      return "made";
    },
    writeFile: async (input) => {
      calls.push(["writeFile", input]);
      return !fails.write;
    },
    setIcon: async (projectId, faviconPath) => calls.push(["setIcon", projectId, faviconPath]),
    arrived: async (projectId) => projects.find((project) => project.id === projectId) ?? null,
  };
  return { calls, commands };
}

describe("the Disk project", () => {
  it("is the machine's project in the Disk folder, whatever it is called now", async () => {
    const renamed = { id: "disk", title: "Cleanup", workspaceRoot: `${ROOT}/disk` };
    const { calls, commands } = machine([
      { id: "theirs", title: "Disk", workspaceRoot: `${ROOT}/disk-2` },
      renamed,
    ]);
    expect(await openDiskProject(ROOT, commands)).toBe(renamed);
    expect(calls).toEqual([]);
  });

  it("is made in that folder, wearing its icon, when the machine has none", async () => {
    const { calls, commands } = machine([
      { id: "theirs", title: "Disk", workspaceRoot: `${ROOT}/disk-2` },
    ]);
    expect(await openDiskProject(`${ROOT}/`, commands)).toEqual({
      id: "made",
      title: "Disk",
      workspaceRoot: `${ROOT}/disk`,
    });
    expect(calls).toEqual([
      ["create", { title: "Disk", workspaceRoot: `${ROOT}/disk` }],
      [
        "writeFile",
        { cwd: `${ROOT}/disk`, relativePath: DISK_PROJECT.icon, contents: DISK_PROJECT_ICON },
      ],
      ["setIcon", "made", DISK_PROJECT.icon],
    ]);
  });

  it("opens without its icon when the icon couldn't be written, and not at all when it couldn't be made", async () => {
    const unwritten = machine([], { write: true });
    expect(await openDiskProject(ROOT, unwritten.commands)).toMatchObject({ id: "made" });
    expect(unwritten.calls.map(([name]) => name)).toEqual(["create", "writeFile"]);

    const unmade = machine([], { create: true });
    expect(await openDiskProject(ROOT, unmade.commands)).toBeNull();
    expect(unmade.calls.map(([name]) => name)).toEqual(["create"]);
  });

  it("lives in the machine's own path form", () => {
    expect(diskProjectFolder("/home/cells/.stemcells/projects")).toBe(`${ROOT}/disk`);
    expect(diskProjectFolder("C:\\Users\\cells\\.stemcells\\projects\\")).toBe(
      "C:\\Users\\cells\\.stemcells\\projects\\disk",
    );
    expect(diskProjectFolder("\\\\host\\share\\projects")).toBe("\\\\host\\share\\projects\\disk");
  });
});

describe("pickReadyDiskModel", () => {
  const make = (instanceId: string, model: string) => ({ instanceId, model });
  const provider = (
    instanceId: string,
    ready: boolean,
    models: ReadonlyArray<{ readonly slug: string; readonly isDefault?: boolean }>,
  ): ReadyProviderCandidate => ({ instanceId, ready, models });

  it("keeps the preferred model when its provider is ready", () => {
    const preferred = {
      instanceId: "codex",
      model: "gpt-5.4",
      options: [{ id: "effort", value: "high" }],
    };
    expect(
      pickReadyDiskModel(
        [
          provider("claude", true, [{ slug: "claude-sonnet", isDefault: true }]),
          provider("codex", true, [{ slug: "gpt-5.3", isDefault: true }]),
        ],
        preferred,
        make,
      ),
    ).toBe(preferred);
  });

  it("falls back to the first ready provider's default model when preferred is unavailable or absent", () => {
    expect(
      pickReadyDiskModel(
        [
          provider("codex", false, [{ slug: "gpt-5.4", isDefault: true }]),
          provider("claude", true, [
            { slug: "claude-haiku" },
            { slug: "claude-sonnet", isDefault: true },
          ]),
        ],
        make("codex", "gpt-5.4"),
        make,
      ),
    ).toEqual({ instanceId: "claude", model: "claude-sonnet" });

    expect(pickReadyDiskModel([provider("cursor", true, [{ slug: "auto" }])], null, make)).toEqual({
      instanceId: "cursor",
      model: "auto",
    });
  });

  it("returns null when no provider is ready with a model", () => {
    expect(
      pickReadyDiskModel(
        [
          provider("codex", false, [{ slug: "gpt-5.4", isDefault: true }]),
          provider("empty", true, []),
        ],
        make("codex", "gpt-5.4"),
        make,
      ),
    ).toBeNull();
  });
});
