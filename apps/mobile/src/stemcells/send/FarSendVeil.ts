// Dims a chat's feed while a send from far up it is put at its end (`farSend.ts`): the feed's
// rows, on the UI thread, in no view of their own. A view around the list stood between the
// screen's scroll marker and its scroll view.
import { useEffect, useSyncExternalStore } from "react";
import {
  Easing,
  setNativeProps,
  useAnimatedReaction,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { FAR_SEND, isDipped, subscribeDips } from "./farSend";
import type { FeedScroll } from "./feedScroll";

export function useFarSendVeil(threadKey: string, feed: FeedScroll): void {
  const dipped = useSyncExternalStore(subscribeDips, () => isDipped(threadKey));
  const veil = useSharedValue(1);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Drives the feed's opacity on the UI thread from the list's say.
  useEffect(() => {
    veil.value = withTiming(dipped ? 0 : 1, {
      duration: dipped ? FAR_SEND.out : FAR_SEND.back,
      easing: Easing.out(Easing.quad),
    });
  }, [dipped, veil]);
  useAnimatedReaction(
    () => veil.value,
    (now, before) => {
      if (before !== null && now !== before) setNativeProps(feed.content, { opacity: now });
    },
  );
}
