/**
 * Where each enabled Claude instance's account profile is, as the Claude driver finds it
 * (`ClaudeDriver.ts`, `accountConfigPath`): `<config folder>/.claude.json` for an instance with
 * its own folder, else `~/.claude.json`. Aski's instance shares the default folder.
 */
import {
  ClaudeSettings,
  resolveProviderInstanceEnabled,
  type ProviderInstanceConfig,
} from "@t3tools/contracts";
import { mergeProviderInstanceEnvironment } from "@t3tools/provider-core/server/instanceEnvironment";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

import { claudeAccountConfigPath } from "../../provider/claudeResetCredits.ts";
import { resolveClaudeHomePath } from "../../provider/Drivers/ClaudeHome.ts";
import { deriveProviderInstanceConfigMap } from "../../provider/ProviderInstanceRegistryHydration.ts";
import * as ServerSettings from "../../serverSettings.ts";

const decodeClaudeSettings = Schema.decodeUnknownEffect(ClaudeSettings);

export const makeClaudeProfiles = Effect.gen(function* () {
  const settings = yield* ServerSettings.ServerSettingsService;
  const hostEnvironment = yield* HostProcess.Environment;
  const home = yield* HostProcess.HomeDirectory;
  const path = yield* Path.Path;

  const profileOf = Effect.fn("ClaudeProfiles.profileOf")(
    function* (instanceId: string, instance: ProviderInstanceConfig) {
      const config = yield* decodeClaudeSettings(instance.config ?? {});
      const env = yield* mergeProviderInstanceEnvironment(instance.environment, hostEnvironment);
      const configDir = yield* resolveClaudeHomePath(config, env);
      const own = config.homePath.trim() !== "" || (env.CLAUDE_CONFIG_DIR?.trim() ?? "") !== "";
      return { instanceId, path: yield* claudeAccountConfigPath(own ? configDir : undefined) };
    },
    Effect.provideService(Path.Path, path),
    Effect.provideService(HostProcess.HomeDirectory, home),
    Effect.option,
  );

  return settings.getSettings.pipe(
    Effect.flatMap((current) =>
      Effect.forEach(
        Object.entries(deriveProviderInstanceConfigMap(current)).filter(
          ([, instance]) =>
            instance.driver === "claudeAgent" && resolveProviderInstanceEnabled(instance),
        ),
        ([instanceId, instance]) => profileOf(instanceId, instance),
      ),
    ),
    Effect.map((found) => found.filter(Option.isSome).map((each) => each.value)),
    Effect.orElseSucceed(() => []),
  );
});
