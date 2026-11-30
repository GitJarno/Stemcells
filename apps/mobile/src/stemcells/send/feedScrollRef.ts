// The feed's list hands its scroll view in by its chat (`upstream/substitutes/
// legendapp-list-keyboard.tsx`), for the send's ghosts to ride its scroll (`feedScroll.ts`).
// Apart from it, so the list's substitute loads no Reanimated.
import type { Ref } from "react";

/** RN's ScrollView, as far as this needs it. */
export interface ScrollInstance {
  readonly getInnerViewRef?: () => unknown;
}

const scrolls = new Map<string, ScrollInstance>();
const listeners = new Set<() => void>();
const refs = new Map<string, { own: Ref<unknown> | undefined; ref: (node: unknown) => void }>();

function handOn(own: Ref<unknown> | undefined, node: unknown) {
  if (typeof own === "function") own(node);
  else if (own) (own as { current: unknown }).current = node;
}

/** The list's scroll view ref for the feed of `key`: hands the view in, and on to `own`. */
export function feedScrollRef<T>(key: unknown, own: Ref<T> | undefined): Ref<T> | undefined {
  if (typeof key !== "string") return own;
  const kept = refs.get(key);
  if (kept !== undefined) {
    kept.own = own as Ref<unknown> | undefined;
    return kept.ref;
  }
  const entry = {
    own: own as Ref<unknown> | undefined,
    ref: (node: unknown) => {
      handOn(entry.own, node);
      if (node === null) scrolls.delete(key);
      else scrolls.set(key, node as ScrollInstance);
      listeners.forEach((listener) => listener());
    },
  };
  refs.set(key, entry);
  return entry.ref;
}

export function subscribeFeedScrolls(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function feedScrollOf(key: string): ScrollInstance | null {
  return scrolls.get(key) ?? null;
}
