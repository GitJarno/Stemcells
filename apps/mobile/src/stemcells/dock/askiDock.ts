// Aski's button in the dock of the chat it floats over: the dock draws it as its rightmost item,
// so it rides the composer's top and the keyboard with the rest, frame for frame. The button's
// layer over the window (`aski/AskiButton.tsx`) decides where it shows and hands over what to
// draw; each chat's dock says it is there. Off a chat, or on the Duo's rail, the layer keeps it.
import { createContext, type ReactElement, useLayoutEffect, useSyncExternalStore } from "react";

/** The size the dock draws its items at, for the button it is handed: null outside a dock. */
export const DockItemSize = createContext<{
  readonly height: number;
  readonly slop: number;
} | null>(null);

const docks = new Map<string, number>();
let docked: { readonly key: string; readonly button: ReactElement } | null = null;
const listeners = new Set<() => void>();

function changed() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The key a chat's dock and Aski's button both name it by. */
export const dockKey = (chat: { readonly environmentId: string; readonly threadId: string }) =>
  `${chat.environmentId}:${chat.threadId}`;

/** A dock, while it shows (a chat kept behind is hidden, and its effects stop), says it is there. */
export function useDockHere(key: string | null): void {
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- tells the window's layer, outside this tree, that this chat has a dock to stand Aski's button in
  useLayoutEffect(() => {
    if (key === null) return;
    docks.set(key, (docks.get(key) ?? 0) + 1);
    changed();
    return () => {
      const left = (docks.get(key) ?? 1) - 1;
      if (left === 0) docks.delete(key);
      else docks.set(key, left);
      changed();
    };
  }, [key]);
}

/** Whether the chat named by `key` shows a dock now. */
export function useHasDock(key: string | null): boolean {
  return useSyncExternalStore(subscribe, () => key !== null && docks.has(key));
}

/** The layer hands the dock of `key` the button to draw, or takes it back (null). */
export function useDockAski(entry: { readonly key: string; readonly button: ReactElement } | null) {
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- hands the button to the dock in the chat's own tree, which the window's layer can't render into
  useLayoutEffect(() => {
    docked = entry;
    changed();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- takes the button back from the dock as the layer goes
  useLayoutEffect(
    () => () => {
      docked = null;
      changed();
    },
    [],
  );
}

/** The button the dock of `key` draws, if Aski floats over its chat. */
export function useDockedAski(key: string | null): ReactElement | null {
  return useSyncExternalStore(subscribe, () =>
    key !== null && docked?.key === key ? docked.button : null,
  );
}
