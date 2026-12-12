import * as Effect from "effect/Effect";
import * as Path from "effect/Path";

import * as ServerConfig from "../../config.ts";
import * as ServerSettings from "../../serverSettings.ts";

/** Where Stemcells records the defaults it has applied, each by its setting's name. */
export const appliedDefaultsPath = Effect.gen(function* () {
  const config = yield* ServerConfig.ServerConfig;
  const path = yield* Path.Path;
  return path.join(config.stateDir, "stemcells", "defaults.json");
});

type Switch = "sidebarAutoSettleOnMerge" | "autoResumeLimitedThreads" | "promptSuggestionsEnabled";

export const readSwitch = Effect.fn("UpstreamDefaults.readSwitch")(function* (key: Switch) {
  const settings = yield* ServerSettings.ServerSettingsService;
  return (yield* settings.getSettings)[key];
});

export const setSwitch = Effect.fn("UpstreamDefaults.setSwitch")(function* (
  key: Switch,
  on: boolean,
) {
  const settings = yield* ServerSettings.ServerSettingsService;
  yield* settings.updateSettings({ [key]: on });
});
