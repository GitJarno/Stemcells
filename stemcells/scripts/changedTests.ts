// oxlint-disable effecttsgo/node-builtin-import -- reads the tree as check:changed picks its tests.
/**
 * Our tests a change selects beyond the ones beside its files, for `vp run check:changed`
 * (`scripts/check-changed.ts`, one seam). Each of these reads files it doesn't sit beside, so
 * without this a change passes check:changed and fails check-local's `ours` gate.
 */
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

const OURS = ["apps/web/src/stemcells", "apps/mobile/src/stemcells", "apps/server/src/stemcells"]
  .concat(["apps/desktop/src/stemcells", "stemcells"])
  .map((dir) => `${dir}/`);
const TEST = /\.test\.[cm]?[jt]sx?$/;
const BROWSER_TEST = /\.browser\.test\.tsx?$/;
const CODE = /\.[cm]?[jt]sx?$/;

/** Tests that read a whole tree, and the changed files that select them. */
export const TREE_READERS: ReadonlyArray<{ readonly test: string; readonly reads: RegExp }> = [
  // Every stylesheet of ours, for a `:has()` that names nothing.
  {
    test: "apps/web/src/stemcells/tabs/restyle.test.ts",
    reads: /^apps\/web\/src\/stemcells\/.+\.css$/,
  },
  // What the phone bundles from outside its folder, for calls Hermes lacks.
  {
    test: "apps/mobile/src/stemcells/cell/hermes.test.ts",
    reads: /^(?:stemcells|apps\/web\/src\/stemcells)\/.+\.tsx?$/,
  },
  // The web's and the phone's messages, for "thread" where the build can't say Cell.
  {
    test: "stemcells/brand/cellWords.test.ts",
    reads: /^(?:apps\/(?:web|mobile)\/src|packages\/[^/]+\/src)\/.+\.(?:tsx?|json)$/,
  },
  // The phone's import graph, for a loop through an adapter.
  { test: "apps/mobile/src/dependency-graph.test.ts", reads: /^apps\/mobile\/src\/stemcells\// },
  ...["web", "mobile", "server", "desktop"].map((app) => ({
    test: `apps/${app}/src/stemcells/boundary.test.ts`,
    reads: new RegExp(`^apps/${app}/src/stemcells/`),
  })),
  { test: "stemcells/boundary/boundary.test.ts", reads: /^stemcells\/.+\.tsx?$/ },
];

function filesUnder(root: string, dir: string): string[] {
  const at = NodePath.join(root, dir);
  if (!NodeFS.existsSync(at)) return [];
  return NodeFS.readdirSync(at, { recursive: true, encoding: "utf8" })
    .filter((file) => !file.split(NodePath.sep).includes("node_modules"))
    .map((file) => `${dir}${file.split(NodePath.sep).join("/")}`);
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A file's relative imports (and the web's `~/`), resolved to files in the tree. */
function importsOf(root: string, file: string, source: string): string[] {
  const found: string[] = [];
  for (const [, specifier] of source.matchAll(/(?:from|import)\s*\(?\s*["']([.~][^"']*)["']/g)) {
    const base = specifier!.startsWith("~/")
      ? NodePath.posix.join("apps/web/src", specifier!.slice(2))
      : NodePath.posix.join(NodePath.posix.dirname(file), specifier!);
    const next = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find(
      (candidate) =>
        NodeFS.statSync(NodePath.join(root, candidate), { throwIfNoEntry: false })?.isFile(),
    );
    if (next !== undefined) found.push(next);
  }
  return found;
}

/**
 * The tests of ours that `files` (paths from the repository's root) select:
 * - a tree reader whose tree a file is in (`TREE_READERS`);
 * - a test that names a file, as one reading a stylesheet or an upstream view's text does;
 * - a browser test that reaches a file through its imports, as the gate runs none of them.
 */
export function changedStemcellsTests(root: string, files: ReadonlyArray<string>): string[] {
  const selected = new Set<string>();
  for (const { test, reads } of TREE_READERS) {
    if (files.some((file) => reads.test(file))) selected.add(test);
  }
  const tests = OURS.flatMap((dir) => filesUnder(root, dir)).filter((file) => TEST.test(file));
  const named = files
    .filter((file) => !TEST.test(file))
    .map((file) => new RegExp(`(?<![\\w.-])${escape(NodePath.posix.basename(file))}(?![\\w-])`));
  const changed = new Set(files);
  const sources = new Map<string, string>();
  const read = (file: string) => {
    let source = sources.get(file);
    if (source === undefined) {
      source = NodeFS.readFileSync(NodePath.join(root, file), "utf8");
      sources.set(file, source);
    }
    return source;
  };
  const imports = new Map<string, string[]>();
  const reachesChange = (test: string): boolean => {
    const seen = new Set<string>();
    const stack = [test];
    while (stack.length > 0) {
      const file = stack.pop()!;
      if (seen.has(file)) continue;
      seen.add(file);
      if (file !== test && changed.has(file)) return true;
      if (!CODE.test(file)) continue;
      let next = imports.get(file);
      if (next === undefined) {
        next = importsOf(root, file, read(file));
        imports.set(file, next);
      }
      stack.push(...next);
    }
    return false;
  };
  for (const test of tests) {
    if (named.some((name) => name.test(read(test)))) selected.add(test);
    else if (BROWSER_TEST.test(test) && reachesChange(test)) selected.add(test);
  }
  return [...selected].filter((test) => NodeFS.existsSync(NodePath.join(root, test))).sort();
}
