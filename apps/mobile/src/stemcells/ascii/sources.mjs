// What the phone's page bundle is built from (`stemcells/scripts/ascii-page`): the ASCII motor and
// the scene kit it reads, hashed together, so a test can tell a stale bundle.
import * as NodeCrypto from "node:crypto";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

const ROOTS = [
  "apps/web/src/stemcells/ascii",
  "apps/web/src/stemcells/aski/canon.ts",
  "apps/web/src/stemcells/aski/math.ts",
];

function files(path) {
  if (NodeFS.statSync(path).isFile()) return [path];
  return NodeFS.readdirSync(path)
    .flatMap((name) => files(NodePath.join(path, name)))
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"));
}

/** The hash of the bundle's sources, from the repository's root. */
export function sourcesHash(root) {
  const hash = NodeCrypto.createHash("sha256");
  // flatMap makes a new array, so sorting it in place is safe (Hermes has no toSorted).
  for (const file of ROOTS.flatMap((r) => files(NodePath.join(root, r))).sort()) {
    hash.update(NodePath.relative(root, file));
    hash.update(NodeFS.readFileSync(file));
  }
  return hash.digest("hex").slice(0, 16);
}
