import {
  ClaudeSettings,
  resolveProviderInstanceEnabled,
  type ProviderInstanceConfig,
  type ServerSettings,
} from "@t3tools/contracts";
import { mergeProviderInstanceEnvironment } from "@t3tools/provider-core/server/instanceEnvironment";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as Equal from "effect/Equal";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";

import { resolveClaudeHomePath } from "../../provider/Drivers/ClaudeHome.ts";
import { deriveProviderInstanceConfigMap } from "../../provider/ProviderInstanceRegistryHydration.ts";
import * as ServerSettingsModule from "../../serverSettings.ts";
import { isPlainClaudeLogin } from "../accounts/claudeLogins.ts";
import { SHARED_SETUP, shareClaudeSetup } from "../accounts/sharedSetup.ts";

// Each Claude subscription is an instance on its own config folder, and a person moves Cells
// between them. Every plain-login account folder links the person's setup from the folder a
// plain `claude` uses, so each account is the same agent.

const CLAUDE_DRIVER = "claudeAgent";
const decodeClaudeSettings = Schema.decodeUnknownEffect(ClaudeSettings);

/** Where an instance's Claude keeps its setup, and whether it runs on Claude Code's own login. */
const accountFolder = Effect.fn("Stemcells.claudeAccountFolder")(function* (
  instance: ProviderInstanceConfig,
  hostEnvironment: NodeJS.ProcessEnv,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const config = yield* decodeClaudeSettings(instance.config ?? {});
  const env = {
    ...(yield* mergeProviderInstanceEnvironment(instance.environment, hostEnvironment)),
  };
  // Upstream's merge skips a secret it hasn't read; that it's set is enough to tell a key here.
  for (const variable of instance.environment ?? []) {
    if (typeof variable.value !== "string") env[variable.name] = "secret";
  }
  const folder = yield* resolveClaudeHomePath(config, env);
  const readSettings = (from: string) =>
    fs
      .readFileString(path.join(from, "settings.json"))
      .pipe(Effect.option, Effect.map(Option.getOrUndefined));
  const plain = (settingsJson: string | undefined) =>
    isPlainClaudeLogin({ env, settingsJson, launchArgs: config.launchArgs });
  return { folder, plain, ownSettings: yield* readSettings(folder), readSettings };
});

/** Links the default folder's setup into every other enabled plain-login Claude folder. */
export const shareClaudeSetups = Effect.fn("Stemcells.shareClaudeSetups")(function* (
  settings: ServerSettings,
  logged: Set<string>,
) {
  const fs = yield* FileSystem.FileSystem;
  const hostEnvironment = yield* HostProcess.Environment;
  const real = (folder: string) => fs.realPath(folder).pipe(Effect.orElseSucceed(() => folder));
  const defaultFolder = yield* resolveClaudeHomePath({ homePath: "" }, hostEnvironment);
  const defaultReal = yield* real(defaultFolder);

  for (const [instanceId, instance] of Object.entries(deriveProviderInstanceConfigMap(settings))) {
    if (instance.driver !== CLAUDE_DRIVER || !resolveProviderInstanceEnabled(instance)) continue;
    yield* Effect.gen(function* () {
      const account = yield* accountFolder(instance, hostEnvironment);
      if ((yield* real(account.folder)) === defaultReal) return;
      if (!account.plain(account.ownSettings)) return;
      // The default's settings.json may name a router or a key helper, which would make this
      // account another provider: then the account keeps its own settings.
      const shareSettings = account.plain(yield* account.readSettings(defaultFolder));
      const shared = yield* shareClaudeSetup({
        from: defaultFolder,
        into: account.folder,
        entries: SHARED_SETUP.filter((entry) => shareSettings || entry !== "settings.json"),
      });
      if (shared.linked.length > 0) {
        yield* Effect.logInfo("Stemcells: a Claude account shares the person's setup", {
          instanceId,
          linked: shared.linked,
        });
      }
      const fresh = shared.kept.filter((entry) => !logged.has(`${account.folder}\0${entry}`));
      if (fresh.length === 0) return;
      for (const entry of fresh) logged.add(`${account.folder}\0${entry}`);
      yield* Effect.logInfo("Stemcells: a Claude account keeps its own copy of shared setup", {
        instanceId,
        folder: account.folder,
        kept: fresh,
      });
    }).pipe(
      Effect.catchCause((cause) =>
        Effect.logWarning("Stemcells: a Claude account's setup wasn't shared", {
          instanceId,
          cause,
        }),
      ),
    );
  }
});

/** At start, and whenever the provider instances change. */
export const layer = Layer.effectDiscard(
  Effect.gen(function* () {
    const settingsService = yield* ServerSettingsModule.ServerSettingsService;
    const logged = new Set<string>();
    const changes = yield* settingsService.subscribeChanges;
    let last: ServerSettings | undefined;
    const run = (settings: ServerSettings) => {
      if (last !== undefined && sameInstances(settings, last)) return Effect.void;
      last = settings;
      return shareClaudeSetups(settings, logged).pipe(
        Effect.catchCause((cause) =>
          Effect.logWarning("Stemcells: Claude accounts' setup wasn't shared", { cause }),
        ),
      );
    };
    yield* settingsService.ready.pipe(
      Effect.andThen(settingsService.getSettings),
      Effect.flatMap(run),
      Effect.catchCause((cause) =>
        Effect.logWarning("Stemcells: settings unread; Claude setup not shared", { cause }),
      ),
      Effect.andThen(Stream.runForEach(changes, run)),
      Effect.forkScoped,
    );
  }),
);

const sameInstances = (a: ServerSettings, b: ServerSettings) =>
  Equal.equals(a.providerInstances, b.providerInstances) &&
  Equal.equals(a.projectSettingsOverrides, b.projectSettingsOverrides);
