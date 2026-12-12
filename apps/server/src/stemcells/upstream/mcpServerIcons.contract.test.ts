// oxlint-disable effecttsgo/node-builtin-import -- reads the server's source on disk.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

import { assert, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { McpServerIcons } from "../../mcp/McpServerIcons.ts";
import { mcpServerIcons } from "../layer.ts";

// Contract: listing the person's MCP servers asks no host for an icon. If this fails after a
// sync, upstream's lookup, which fetches favicons from each server's domain, is live again.

const serverSrc = NodePath.resolve(
  NodePath.dirname(NodeURL.fileURLToPath(import.meta.url)),
  "../..",
);

it.effect("an MCP server's icon is none, signed in or not", () =>
  Effect.gen(function* () {
    const icons = yield* McpServerIcons;
    assert.isUndefined(yield* icons.iconFor("https://mcp.example.com/mcp"));
    assert.isUndefined(
      yield* icons.iconFor("https://mcp.example.com/mcp", { authorization: "Bearer token" }),
    );
  }).pipe(Effect.provide(mcpServerIcons(McpServerIcons))),
);

it("the server provides Stemcells' icons, and nothing provides upstream's", () => {
  const server = NodeFS.readFileSync(NodePath.join(serverSrc, "server.ts"), "utf8");
  assert.include(
    server,
    "Layer.provideMerge(Stemcells.mcpServerIcons(McpServerIcons.McpServerIcons))",
  );

  const live = /McpServerIcons\.layer\b/;
  const offenders = NodeFS.readdirSync(serverSrc, { recursive: true })
    .map(String)
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    .filter((file) => live.test(NodeFS.readFileSync(NodePath.join(serverSrc, file), "utf8")));
  assert.deepEqual(offenders, []);
});
