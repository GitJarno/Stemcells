#!/usr/bin/env node
// Builds the new chat's scenes' lab page into a folder: `node stemcells/lab/scenes/build.mjs <folder>`,
// then open its index.html (`?scene=fireside&theme=light&hour=22`).
import * as NodeFS from "node:fs";
import * as NodeModule from "node:module";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

const here = NodePath.dirname(NodeURL.fileURLToPath(import.meta.url));
const web = NodePath.join(here, "../../../apps/web");
const out = NodePath.resolve(process.argv[2] ?? "scenes-lab");
const { build } = await import(
  NodeModule.createRequire(NodePath.join(web, "package.json")).resolve("vite")
);
const built = await build({
  root: web,
  configFile: false,
  logLevel: "warn",
  build: {
    write: false,
    minify: false,
    target: "es2022",
    lib: { entry: NodePath.join(here, "page.ts"), formats: ["iife"], name: "ScenesLab" },
  },
});
const chunk = [built].flat()[0].output.find((o) => o.type === "chunk");
NodeFS.mkdirSync(out, { recursive: true });
NodeFS.writeFileSync(NodePath.join(out, "page.js"), chunk.code);
NodeFS.writeFileSync(
  NodePath.join(out, "index.html"),
  `<!doctype html><meta charset="utf-8"><title>Scenes lab</title><body><script src="page.js"></script>`,
);
console.log(`${out}/index.html`);
