// Where Aski's button on the rail is said and taken up (`railItem.ts`): `AskiButton.tsx` tells
// it here, and T3's header reads it as it builds its trailing items
// (`native/V5StackHeader.ios.tsx`, `stemcells/seams/mobile.md`).

import { NavigationContext } from "@react-navigation/native";
import { use, useEffect, useSyncExternalStore } from "react";

import { type HeaderItem, type RailAski, railItemOf, underNewCell } from "./railItem";

const listeners = new Set<() => void>();
let told: RailAski | null = null;
let held = { hosts: 0, turn: 0 };

function changed() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Aski's button says what it is while it belongs on the rail; null takes it off, and the next time on is a new turn. */
export function tellRail(aski: RailAski | null) {
  told = aski;
  if (aski === null) held = { hosts: held.hosts, turn: held.turn + 1 };
  changed();
}

/**
 * How many headers hold Aski's button among their items (none, and it stands over the tabs), and
 * which turn of that count this is.
 */
export function useRailHosts(): { readonly hosts: number; readonly turn: number } {
  return useSyncExternalStore(subscribe, () => held);
}

function hold(by: number) {
  held = { hosts: held.hosts + by, turn: held.turn + 1 };
  changed();
}

const NEVER = () => () => {};

/** Whether this header's screen has navigation's focus; a header of no screen (an empty column's) always. */
function useInFront(): boolean {
  const navigation = use(NavigationContext);
  return useSyncExternalStore(
    navigation === undefined
      ? NEVER
      : (listener) => {
          const focus = navigation.addListener("focus", listener);
          const blur = navigation.addListener("blur", listener);
          return () => {
            focus();
            blur();
          };
        },
    () => navigation?.isFocused() ?? true,
  );
}

/**
 * T3's header hands its trailing items here as it builds them: on the rail, Aski's button goes in
 * under New Cell, and the header counts as holding it while its screen is in front (the list
 * under a chat keeps its New Cell, out of sight).
 */
export function useAskiOnRail(trailing: HeaderItem[]): void {
  const aski = useSyncExternalStore(subscribe, () => told);
  const inFront = useInFront();
  const items = aski === null ? null : underNewCell(trailing, railItemOf(aski));
  const holds = items !== null && inFront;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- tells Aski's button, drawn in a layer over the window, that a header holds it, so it doesn't also stand over the tabs
  useEffect(() => {
    if (!holds) return;
    hold(1);
    return () => hold(-1);
  }, [holds]);
  if (items !== null) trailing.splice(0, trailing.length, ...items);
}
