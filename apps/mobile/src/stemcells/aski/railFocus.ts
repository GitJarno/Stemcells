// Navigation's focus and route for the rail's stores (`rail.ts`, `railHost.ts`), handed to them
// once by `pages.tsx`.

import { NavigationContext, NavigationRouteContext } from "@react-navigation/native";
import { use, useSyncExternalStore } from "react";

/** Whether the screen this runs in has navigation's focus; true outside a navigator's screen. */
export function useScreenFocused(): boolean {
  const navigation = use(NavigationContext);
  return useSyncExternalStore(
    (change) => {
      if (navigation === undefined) return () => {};
      const on = navigation.addListener("focus", change);
      const off = navigation.addListener("blur", change);
      return () => {
        on();
        off();
      };
    },
    () => navigation?.isFocused() ?? true,
  );
}

/** The route of the screen this runs in; null outside a navigator's screen. */
export function useScreenRoute(): string | null {
  return use(NavigationRouteContext)?.key ?? null;
}
