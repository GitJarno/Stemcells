// Where a chat's feed is drawn, for the send's ghosts: on Fabric a row measures where JS last
// committed its list's scroll, frames behind while the keyboard scrolls the feed; the list's
// own UI-thread scroll events say where it is now (`feedScrollRef.ts` hands the view in).
import { useLayoutEffect, useSyncExternalStore } from "react";
import type { View } from "react-native";
import {
  type AnimatedRef,
  measure,
  type SharedValue,
  useAnimatedRef,
  useEvent,
  useSharedValue,
} from "react-native-reanimated";

import { feedScrollOf, subscribeFeedScrolls } from "./feedScrollRef";

export interface FeedScroll {
  readonly scroll: AnimatedRef<View>;
  readonly content: AnimatedRef<View>;
  /** The scroll's offset as last drawn, null until the feed has scrolled. */
  readonly offset: SharedValue<{ x: number; y: number } | null>;
  /** Whether a finger holds the feed. */
  readonly held: SharedValue<boolean>;
}

/** A worklet event handler as Reanimated's `useEvent` returns it. */
interface Registered {
  readonly workletEventHandler: {
    registerForEvents: (tag: number) => void;
    unregisterFromEvents: (tag: number) => void;
  };
}

/** The feed of `key`'s scroll, live on the UI thread. */
export function useFeedScroll(key: string): FeedScroll {
  const instance = useSyncExternalStore(subscribeFeedScrolls, () => feedScrollOf(key));
  const scroll = useAnimatedRef<View>();
  const content = useAnimatedRef<View>();
  const offset = useSharedValue<{ x: number; y: number } | null>(null);
  const held = useSharedValue(false);
  const handler = useEvent<{ contentOffset: { x: number; y: number } }>(
    (event) => {
      "worklet";
      offset.set({ x: event.contentOffset.x, y: event.contentOffset.y });
    },
    ["onScroll", "onScrollEndDrag", "onMomentumScrollEnd"],
  ) as unknown as Registered;
  const touch = useEvent<{ eventName: string }>(
    (event) => {
      "worklet";
      held.set(event.eventName.endsWith("BeginDrag"));
    },
    ["onScrollBeginDrag", "onScrollEndDrag"],
  ) as unknown as Registered;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Listens to the feed's native scroll view on the UI thread, as Reanimated's own useScrollOffset does.
  useLayoutEffect(() => {
    if (instance === null) return;
    scroll(instance as never);
    content((instance.getInnerViewRef?.() ?? null) as never);
    offset.set(null);
    held.set(false);
    return scroll.observe((tag) => {
      if (typeof tag !== "number") return;
      handler.workletEventHandler.registerForEvents(tag);
      touch.workletEventHandler.registerForEvents(tag);
      return () => {
        handler.workletEventHandler.unregisterFromEvents(tag);
        touch.workletEventHandler.unregisterFromEvents(tag);
      };
    });
  }, [instance, scroll, content, offset, held, handler, touch]);
  return { scroll, content, offset, held };
}

/** How far the feed is drawn from where its rows measure (px): add it to a row's measured place. */
export function feedLag(feed: FeedScroll): { x: number; y: number } {
  "worklet";
  const now = feed.offset.value;
  if (now === null) return { x: 0, y: 0 };
  const box = measure(feed.scroll);
  const inner = measure(feed.content);
  if (box === null || inner === null) return { x: 0, y: 0 };
  return { x: box.pageX - now.x - inner.pageX, y: box.pageY - now.y - inner.pageY };
}
