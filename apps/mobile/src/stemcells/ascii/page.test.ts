import * as NodePath from "node:path";

import { describe, expect, it } from "vite-plus/test";

import { PAGE_SCRIPT, SOURCES } from "./page.generated";
import { sourcesHash } from "./sources.mjs";

describe("the pond's page", () => {
  it("is built from the motor as it stands: run stemcells/scripts/ascii-page after changing it", () => {
    expect(SOURCES).toBe(sourcesHash(NodePath.join(import.meta.dirname, "../../../../..")));
    expect(PAGE_SCRIPT.length).toBeGreaterThan(1000);
  });
});
