import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, describe, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import { SHARED_SETUP, type SharedEntry, shareClaudeSetup } from "./sharedSetup.ts";

const setUp = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fs.makeTempDirectoryScoped({ prefix: "stemcells-shared-setup-" });
  const main = path.join(root, "claude");
  const account = path.join(root, "claude-2");
  yield* fs.makeDirectory(path.join(main, "skills", "review"), { recursive: true });
  yield* fs.makeDirectory(path.join(main, "projects", "-work-app", "memory"), { recursive: true });
  yield* fs.writeFileString(path.join(main, "CLAUDE.md"), "the person's instructions\n");
  yield* fs.writeFileString(path.join(main, "settings.json"), `{"permissions":{}}`);
  yield* fs.writeFileString(path.join(main, "skills", "review", "SKILL.md"), "a skill\n");
  yield* fs.writeFileString(path.join(main, ".claude.json"), `{"oauthAccount":"main"}`);
  yield* fs.writeFileString(path.join(main, ".credentials.json"), "{}");
  const share = (entries: ReadonlyArray<SharedEntry> = SHARED_SETUP) =>
    shareClaudeSetup({ from: main, into: account, entries });
  return { fs, path, main, account, share };
});

describe("an account's Claude folder shares the person's setup", () => {
  it.effect("links what the default folder has into a fresh one, and nothing else", () =>
    Effect.gen(function* () {
      const { fs, path, main, account, share } = yield* setUp;

      const shared = yield* share();

      assert.deepEqual([...shared.linked].sort(), [
        "CLAUDE.md",
        "projects",
        "settings.json",
        "skills",
      ]);
      assert.deepEqual(shared.kept, []);
      assert.equal(yield* fs.readLink(path.join(account, "skills")), path.join(main, "skills"));
      assert.equal(
        yield* fs.readFileString(path.join(account, "CLAUDE.md")),
        "the person's instructions\n",
      );
      // Nothing the default folder lacks is linked, so nothing dangles.
      assert.isFalse(yield* fs.exists(path.join(account, "agents")));
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("never links the login or the credentials", () =>
    Effect.gen(function* () {
      const { fs, path, account, share } = yield* setUp;

      yield* share();

      assert.isFalse(yield* fs.exists(path.join(account, ".claude.json")));
      assert.isFalse(yield* fs.exists(path.join(account, ".credentials.json")));
      assert.isFalse(SHARED_SETUP.some((entry) => entry.startsWith(".")));
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("leaves a folder's own files and folders exactly as they are", () =>
    Effect.gen(function* () {
      const { fs, path, account, share } = yield* setUp;
      yield* fs.makeDirectory(path.join(account, "projects", "-work-app"), { recursive: true });
      yield* fs.writeFileString(path.join(account, "projects", "-work-app", "a.jsonl"), "mine\n");
      yield* fs.writeFileString(path.join(account, "CLAUDE.md"), "this account's own\n");

      const shared = yield* share();

      assert.deepEqual([...shared.kept].sort(), ["CLAUDE.md", "projects"]);
      assert.deepEqual([...shared.linked].sort(), ["settings.json", "skills"]);
      assert.equal(
        yield* fs.readFileString(path.join(account, "CLAUDE.md")),
        "this account's own\n",
      );
      assert.equal(
        yield* fs.readFileString(path.join(account, "projects", "-work-app", "a.jsonl")),
        "mine\n",
      );
      assert.equal((yield* fs.lstat(path.join(account, "projects"))).type, "Directory");
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("a second run changes nothing", () =>
    Effect.gen(function* () {
      const { fs, path, main, account, share } = yield* setUp;
      yield* share();

      const again = yield* share();

      assert.deepEqual(again, { linked: [], kept: [] });
      assert.equal(yield* fs.readLink(path.join(account, "projects")), path.join(main, "projects"));
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("shares only the entries it's given", () =>
    Effect.gen(function* () {
      const { fs, path, account, share } = yield* setUp;

      yield* share(SHARED_SETUP.filter((entry) => entry !== "settings.json"));

      assert.isFalse(yield* fs.exists(path.join(account, "settings.json")));
      assert.isTrue(yield* fs.exists(path.join(account, "CLAUDE.md")));
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
