// The feed's list hands its scroll view in by its chat (`upstream/substitutes/
// legendapp-list-keyboard.tsx`), for the send's ghosts to ride its scroll (`feedScroll.ts`), and
// says once it draws its rows: a new view keeps them hidden until it has placed them, and the
// ghosts land only on a message that shows. Apart from it, so the substitute loads no Reanimated.
import type { Ref } from "react";

/** RN's ScrollView, as far as this needs it. */
export interface ScrollInstance {
  readonly getInnerViewRef?: () => unknown;
}

const scrolls = new Map<string, ScrollInstance>();
const drawn = new Set<string>();
/** Chats whose mounted list already fired `onReady` for its current scroll view. */
const ready = new Set<string>();
const listeners = new Set<() => void>();
const refs = new Map<
  string,
  {
    own: Ref<unknown> | undefined;
    detached: boolean;
    ref: (node: unknown) => void;
  }
>();

function handOn(own: Ref<unknown> | undefined, node: unknown) {
  if (typeof own === "function") own(node);
  else if (own) (own as { current: unknown }).current = node;
}

/**
 * The list's scroll view ref for the feed of `key`: hands the view in, and on to `own`.
 * When a list already fired `onReady` and its ref is detached then re-attached (React
 * `<Activity mode="hidden">` -> `"visible"`), restoring the scroll view marks `drawn` immediately;
 * mounting a new scroll view without a detach clears `drawn` and `ready` until `onReady` fires.
 */
export function feedScrollRef<T>(key: unknown, own: Ref<T> | undefined): Ref<T> | undefined {
  if (typeof key !== "string") return own;
  const kept = refs.get(key);
  if (kept !== undefined) {
    kept.own = own as Ref<unknown> | undefined;
    return kept.ref;
  }
  const entry = {
    own: own as Ref<unknown> | undefined,
    detached: false,
    ref: (node: unknown) => {
      handOn(entry.own, node);
      if (node === null) {
        entry.detached = true;
        drawn.delete(key);
        scrolls.delete(key);
      } else {
        scrolls.set(key, node as ScrollInstance);
        if (entry.detached && ready.has(key)) {
          drawn.add(key);
        } else {
          drawn.delete(key);
          ready.delete(key);
        }
        entry.detached = false;
      }
      listeners.forEach((listener) => listener());
    },
  };
  refs.set(key, entry);
  return entry.ref;
}

/** The list's `onReady` for the feed of `key`: says its rows are drawn, and hands on to `own`. */
export function feedReady(key: unknown, own: (() => void) | undefined): (() => void) | undefined {
  if (typeof key !== "string") return own;
  return () => {
    own?.();
    ready.add(key);
    drawn.add(key);
    listeners.forEach((listener) => listener());
  };
}

export const feedDrawn = (key: string): boolean => drawn.has(key);

export function subscribeFeedScrolls(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function feedScrollOf(key: string): ScrollInstance | null {
  return scrolls.get(key) ?? null;
}
