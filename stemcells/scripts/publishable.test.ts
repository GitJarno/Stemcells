// oxlint-disable effecttsgo/node-builtin-import -- runs publishable in a scratch git repository.
/**
 * publishable stops a push that names something on the person's private list: a commit's author
 * and committer are published with it, as its lines and message are. It also stops a plan, which
 * belongs in the private notes repository, and a branch on the history before the public one.
 */
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";
import { afterEach, describe, expect, it } from "vite-plus/test";

const publishable = NodePath.join(
  NodePath.dirname(NodeURL.fileURLToPath(import.meta.url)),
  "publishable",
);

const scratch: string[] = [];
afterEach(() => {
  for (const dir of scratch.splice(0)) NodeFS.rmSync(dir, { recursive: true, force: true });
});

function repository() {
  const root = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "publishable-"));
  scratch.push(root);
  const terms = NodePath.join(root, "private-terms");
  NodeFS.writeFileSync(terms, "# private\nzanzibar\n");
  const work = NodePath.join(root, "work");
  NodeFS.mkdirSync(work);
  let historyRoot = "";
  const env = (name: string): NodeJS.ProcessEnv => ({
    ...process.env,
    // Not the person's own git config or repository: no hooks, no signing, no leaked GIT_DIR.
    GIT_DIR: undefined,
    GIT_WORK_TREE: undefined,
    GIT_INDEX_FILE: undefined,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_AUTHOR_NAME: name,
    GIT_AUTHOR_EMAIL: "example@example.com",
    GIT_COMMITTER_NAME: "Example",
    GIT_COMMITTER_EMAIL: "example@example.com",
    STEMCELLS_PRIVATE_TERMS: terms,
    STEMCELLS_HISTORY_ROOT: historyRoot,
  });
  const git = (name: string, ...args: string[]) =>
    NodeChildProcess.execFileSync("git", args, { cwd: work, encoding: "utf8", env: env(name) });
  git("Example", "init", "-q", "-b", "main");
  const commit = (author: string, file: string, text: string) => {
    NodeFS.mkdirSync(NodePath.dirname(NodePath.join(work, file)), { recursive: true });
    NodeFS.writeFileSync(NodePath.join(work, file), text);
    git(author, "add", file);
    git(author, "commit", "-q", "-m", `add ${file}`);
    return git(author, "rev-parse", "HEAD").trim();
  };
  const base = commit("Example", "a.txt", "a\n");
  historyRoot = base;
  const old = () => {
    git("Example", "switch", "-q", "--orphan", "old");
    return commit("Example", "old.txt", "old\n");
  };
  const run = (head: string) =>
    NodeChildProcess.spawnSync(publishable, [base, head], {
      cwd: work,
      encoding: "utf8",
      env: env("Example"),
    });
  return { commit, old, run };
}

describe("publishable", () => {
  it("passes a change with nothing private in it", () => {
    const repo = repository();
    const head = repo.commit("Example", "b.txt", "b\n");
    expect(repo.run(head).status).toBe(0);
  });

  it("stops a commit whose author is on the private list", () => {
    const repo = repository();
    const head = repo.commit("Zanzibar Person", "b.txt", "b\n");
    const result = repo.run(head);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("commit identity: Zanzibar Person");
  });

  it("stops a plan added to the public tree", () => {
    const repo = repository();
    const head = repo.commit("Example", "stemcells/tasks/next.md", "# Next\n");
    const result = repo.run(head);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("plan: stemcells/tasks/next.md");
  });

  it("stops a branch on the history before the public one", () => {
    const repo = repository();
    const result = repo.run(repo.old());
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("is on the old history");
  });
});
