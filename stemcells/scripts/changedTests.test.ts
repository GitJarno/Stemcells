// oxlint-disable effecttsgo/node-builtin-import -- checks the selection against this repository's tree.
/**
 * What `vp run check:changed` adds for a change of ours: the tests that read files they don't sit
 * beside, each of which once let a change pass check:changed and fail check-local.
 */
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";
import { describe, expect, it } from "vite-plus/test";

import { changedStemcellsTests, TREE_READERS } from "./changedTests.ts";

const root = NodePath.resolve(NodePath.dirname(NodeURL.fileURLToPath(import.meta.url)), "../..");
const selects = (...files: string[]) => changedStemcellsTests(root, files);

describe("check:changed's tests for a change of ours", () => {
  it("runs the tests that read a stylesheet as text, and the one that reads them all", () => {
    expect(selects("apps/web/src/stemcells/glow/glow.css")).toEqual(
      expect.arrayContaining([
        "apps/web/src/stemcells/glow/halo.test.ts",
        "apps/web/src/stemcells/tabs/restyle.test.ts",
      ]),
    );
  });

  it("runs the phone's Hermes check for shared code the phone bundles", () => {
    expect(selects("stemcells/words/cellNames.ts")).toContain(
      "apps/mobile/src/stemcells/cell/hermes.test.ts",
    );
  });

  it("runs the root suite's check that a message of ours says Cell", () => {
    expect(selects("apps/web/src/stemcells/models/PickControls.tsx")).toContain(
      "stemcells/brand/cellWords.test.ts",
    );
  });

  it("runs a browser test that reaches the change through the modules it imports", () => {
    expect(selects("apps/web/src/stemcells/models/PickControls.tsx")).toContain(
      "apps/web/src/stemcells/upstream/planPick.browser.test.tsx",
    );
  });

  it("runs the phone's import graph and boundary for a change to its adapter", () => {
    expect(selects("apps/mobile/src/stemcells/upstream/home.ts")).toEqual(
      expect.arrayContaining([
        "apps/mobile/src/dependency-graph.test.ts",
        "apps/mobile/src/stemcells/boundary.test.ts",
      ]),
    );
  });

  it("names only tests that exist", () => {
    for (const { test } of TREE_READERS) {
      expect(NodeFS.existsSync(NodePath.join(root, test)), test).toBe(true);
    }
    expect(selects()).toEqual([]);
  });
});
