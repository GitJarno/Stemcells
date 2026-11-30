// Where Aski's button on the rail is said and taken up (`railItem.ts`): `AskiButton.tsx` tells
// it here, and T3's header reads it as it builds its trailing items
// (`native/V5StackHeader.ios.tsx`, `stemcells/seams/mobile.md`).

import { createContext, use, useLayoutEffect, useSyncExternalStore } from "react";

import { type HeaderItem, type RailAski, railItemOf, underNewCell } from "./railItem";

const listeners = new Set<() => void>();
let told: RailAski | null = null;
/** The headers holding Aski's button, each by its screen's route (null: a header of no screen). */
let holders: ReadonlyArray<{ readonly route: string | null }> = [];

/**
 * The route of the screen a header is on (null: a header of no screen). The app hands it in as it
 * starts (`pages.tsx`), so this store, which T3's header imports, pulls in no navigator.
 */
const NoScreen = createContext<string | null>(null);
let useRoute: () => string | null = () => use(NoScreen);

export function railRouteFrom(hook: () => string | null) {
  useRoute = hook;
}

function changed() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Aski's button says what it is while it belongs on the rail; null takes it off. */
export function tellRail(aski: RailAski | null) {
  told = aski;
  changed();
}

/**
 * How many headers on the screen in front hold Aski's button (none, and it stands over the tabs).
 * `front` is the workspace's route in front, which the button reads where it is from: a header
 * under that screen still holds its items, out of sight, and a header of no screen always counts.
 */
export function useRailHosts(front: string | undefined): number {
  const all = useSyncExternalStore(subscribe, () => holders);
  return all.filter((holder) => holder.route === null || holder.route === front).length;
}

function hold(route: string | null) {
  const holder = { route };
  holders = [...holders, holder];
  changed();
  return () => {
    holders = holders.filter((each) => each !== holder);
    changed();
  };
}

/**
 * T3's header hands its trailing items here as it builds them: on the rail, Aski's button goes in
 * under New Cell, and the header holds it for its screen's route.
 */
export function useAskiOnRail(trailing: HeaderItem[]): void {
  const aski = useSyncExternalStore(subscribe, () => told);
  const route = useRoute();
  const items = aski === null ? null : underNewCell(trailing, railItemOf(aski));
  const holds = items !== null;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- tells Aski's button, drawn in a layer over the window, that this header holds it, before the frame paints both
  useLayoutEffect(() => (holds ? hold(route) : undefined), [holds, route]);
  if (items !== null) trailing.splice(0, trailing.length, ...items);
}
