/**
 * The iPhone's launch screen (`app.config.ts` reads this): the home's ground with "stem" at its
 * middle, the opening's first frame (`stemcells/brand/opening.ts`), so the app takes over from it
 * with nothing changing. Android keeps upstream's plain ground, in our colours: its system splash
 * masks an image to the launcher icon's circle.
 */
import type { ExpoConfig } from "expo/config";

import { LAUNCH_LOOKS, LAUNCH_SIDE } from "../../../../../stemcells/brand/opening.ts";

const SPLASH = "expo-splash-screen";

const nameOf = (plugin: NonNullable<ExpoConfig["plugins"]>[number]) =>
  typeof plugin === "string" ? plugin : plugin[0];

/** `config` with the launch screen in the opening's ground and word; `art` is our brand file's path for the config. */
export function withStemcellsLaunch(config: ExpoConfig, art: (file: string) => string): ExpoConfig {
  const plugins = config.plugins ?? [];
  if (!plugins.some((plugin) => nameOf(plugin) === SPLASH)) {
    throw new Error(
      `app.config.ts no longer configures ${SPLASH}, the launch screen the opening takes over from (stemcells/seams.md).`,
    );
  }
  const options = {
    backgroundColor: LAUNCH_LOOKS.paper.ground,
    dark: { backgroundColor: LAUNCH_LOOKS.night.ground },
    ios: {
      backgroundColor: LAUNCH_LOOKS.paper.ground,
      image: art("launch-stem-paper.png"),
      imageWidth: LAUNCH_SIDE,
      resizeMode: "contain",
      dark: {
        backgroundColor: LAUNCH_LOOKS.night.ground,
        image: art("launch-stem-night.png"),
      },
    },
  };
  return {
    ...config,
    plugins: plugins.map((plugin) => (nameOf(plugin) === SPLASH ? [SPLASH, options] : plugin)),
  };
}
