import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, describe, it } from "@effect/vitest";
import {
  DEFAULT_SERVER_SETTINGS,
  ProviderDriverKind,
  ProviderInstanceId,
  type ProviderInstanceConfig,
  type ServerSettings,
} from "@t3tools/contracts";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import { shareClaudeSetups } from "./claudeSetup.ts";

// Contract: upstream's settings name each Claude instance, its config folder (`homePath`, else
// `CLAUDE_CONFIG_DIR`, else `~/.claude`), its environment and launch arguments, and whether it's
// on. Every enabled plain-login one on a folder of its own links the default folder's setup;
// routers, keys, a `--settings` flag and a switched-off instance are left alone.

const claude = ProviderDriverKind.make("claudeAgent");

const settingsWith = (instances: Record<string, Omit<ProviderInstanceConfig, "driver">>) =>
  ({
    ...DEFAULT_SERVER_SETTINGS,
    providerInstances: Object.fromEntries(
      Object.entries(instances).map(([id, instance]) => [
        ProviderInstanceId.make(id),
        { driver: claude, ...instance },
      ]),
    ),
  }) as ServerSettings;

const variable = (name: string, value: string) => ({ name, value, sensitive: false });

const setUp = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const home = yield* fs.makeTempDirectoryScoped({ prefix: "stemcells-claude-setup-" });
  const main = path.join(home, ".claude");
  yield* fs.makeDirectory(path.join(main, "skills"), { recursive: true });
  yield* fs.makeDirectory(path.join(main, "projects"), { recursive: true });
  yield* fs.writeFileString(path.join(main, "CLAUDE.md"), "the person's instructions\n");
  yield* fs.writeFileString(path.join(main, "settings.json"), `{"permissions":{"allow":[]}}`);
  yield* fs.writeFileString(path.join(main, ".claude.json"), `{"oauthAccount":"main"}`);
  const folder = (name: string) => path.join(home, name);
  const share = (settings: ServerSettings) =>
    shareClaudeSetups(settings, new Set()).pipe(
      Effect.provideService(HostProcess.HomeDirectory, home),
      Effect.provideService(HostProcess.Environment, {}),
    );
  return { fs, path, home, main, folder, share };
});

describe("Claude account folders share the person's setup", () => {
  it.effect("an enabled plain login on its own folder links it; every other instance doesn't", () =>
    Effect.gen(function* () {
      const { fs, path, main, folder, share } = yield* setUp;
      yield* fs.makeDirectory(folder(".claude-own-key"), { recursive: true });
      yield* fs.writeFileString(
        path.join(folder(".claude-own-key"), "settings.json"),
        `{"apiKeyHelper":"/usr/local/bin/key"}`,
      );

      yield* share(
        settingsWith({
          claudeAgent: {},
          claudePersonal: { config: { homePath: folder(".claude-2") } },
          claudeByEnv: { environment: [variable("CLAUDE_CONFIG_DIR", folder(".claude-3"))] },
          claudeRouter: {
            config: { homePath: folder(".claude-router") },
            environment: [variable("ANTHROPIC_BASE_URL", "https://router.example.com")],
          },
          claudeKey: {
            config: { homePath: folder(".claude-key") },
            environment: [variable("ANTHROPIC_API_KEY", "sk-example")],
          },
          claudeFlag: {
            config: { homePath: folder(".claude-flag"), launchArgs: "--settings /tmp/x.json" },
          },
          claudeOwnKey: { config: { homePath: folder(".claude-own-key") } },
          claudeOff: { enabled: false, config: { homePath: folder(".claude-off") } },
        }),
      );

      for (const linked of [".claude-2", ".claude-3"]) {
        assert.equal(
          yield* fs.readLink(path.join(folder(linked), "skills")),
          path.join(main, "skills"),
        );
        assert.equal(
          yield* fs.readFileString(path.join(folder(linked), "CLAUDE.md")),
          "the person's instructions\n",
        );
        assert.isFalse(yield* fs.exists(path.join(folder(linked), ".claude.json")));
      }
      for (const alone of [".claude-router", ".claude-key", ".claude-flag", ".claude-off"]) {
        assert.isFalse(yield* fs.exists(folder(alone)), alone);
      }
      assert.deepEqual(yield* fs.readDirectory(folder(".claude-own-key")), ["settings.json"]);
      // The default folder itself gains nothing.
      assert.deepEqual((yield* fs.readDirectory(main)).sort(), [
        ".claude.json",
        "CLAUDE.md",
        "projects",
        "settings.json",
        "skills",
      ]);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("keeps the default's settings.json out when it names a router", () =>
    Effect.gen(function* () {
      const { fs, path, main, folder, share } = yield* setUp;
      yield* fs.writeFileString(
        path.join(main, "settings.json"),
        `{"env":{"ANTHROPIC_BASE_URL":"https://router.example.com"}}`,
      );

      yield* share(settingsWith({ claudePersonal: { config: { homePath: folder(".claude-2") } } }));

      assert.isFalse(yield* fs.exists(path.join(folder(".claude-2"), "settings.json")));
      assert.isTrue(yield* fs.exists(path.join(folder(".claude-2"), "CLAUDE.md")));
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("a folder made earlier keeps its own files, and a second pass changes nothing", () =>
    Effect.gen(function* () {
      const { fs, path, folder, share } = yield* setUp;
      const account = folder(".claude-2");
      yield* fs.makeDirectory(path.join(account, "projects", "-work-app"), { recursive: true });
      yield* fs.writeFileString(path.join(account, "projects", "-work-app", "a.jsonl"), "mine\n");
      const settings = settingsWith({ claudePersonal: { config: { homePath: account } } });

      yield* share(settings);
      const first = (yield* fs.readDirectory(account)).sort();
      yield* share(settings);

      assert.deepEqual((yield* fs.readDirectory(account)).sort(), first);
      assert.equal((yield* fs.lstat(path.join(account, "projects"))).type, "Directory");
      assert.equal(
        yield* fs.readFileString(path.join(account, "projects", "-work-app", "a.jsonl")),
        "mine\n",
      );
      assert.equal((yield* fs.lstat(path.join(account, "CLAUDE.md"))).type, "SymbolicLink");
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
