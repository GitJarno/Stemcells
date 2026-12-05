// Replaces `features/home/home-launch-splash.ts` (`substitutes.cjs`): the home's list holds the
// opening as it holds the launch screen, until it has laid out its rows. Upstream's hold counts only
// until the launch screen goes, which can be before the home is drawn; the opening's counts on.
import * as Upstream from "../../../features/home/home-launch-splash";
import { opening } from "../../opening/state";

export * from "../../../features/home/home-launch-splash";

const held = new Set<() => void>();

export const holdLaunchSplashForHomeRows = (): (() => void) => {
  const release = Upstream.holdLaunchSplashForHomeRows();
  const rows = opening.hold("rows");
  held.add(rows);
  return () => {
    release();
    rows();
    held.delete(rows);
  };
};

/** The rows are laid out, the launch opened another route, or the launch screen went. */
export const settleLaunchSplashHomeRows = (): void => {
  Upstream.settleLaunchSplashHomeRows();
  for (const rows of held) rows();
  held.clear();
};
