// Until navigation has its first route nothing of the first screen exists: the launch screen
// once went at this point, before the home was drawn, and left the window black. The home holds
// the opening from its header's wordmark on; another first route (a chat from a notification)
// has no wordmark to wait for.
import { rootNavigationRef, whenRootNavigationReady } from "../upstream/launch";
import { opening } from "./state";

export function holdForFirstRoute(): void {
  const release = opening.hold("route");
  whenRootNavigationReady(() => {
    const state = rootNavigationRef.getRootState();
    opening.mark("route");
    if (state?.routes[state.index]?.name !== "Home" || opening.landed()) return release();
    const stop = opening.subscribe(() => {
      if (!opening.landed()) return;
      stop();
      release();
    });
  });
}
