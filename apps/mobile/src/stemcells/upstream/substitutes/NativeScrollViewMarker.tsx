// Replaces `native/NativeScrollViewMarker.tsx` (`substitutes.cjs`): in the home, a chat and the
// Duo's columns, a scroll view draws no band under the header (`edge/headerEdge.ts`) and the page
// blurs at the edges instead (`edge/ScreenVeils.tsx`). A stage's list rests under one inset,
// scrolls clear of the stages' pill and carries the title up (`home/StagePages.tsx`).
import {
  cloneElement,
  isValidElement,
  type ComponentProps,
  type Ref,
  use,
  useSyncExternalStore,
} from "react";
import { type ScrollViewInstance, type ScrollViewProps, StyleSheet } from "react-native";

import { PaneContext } from "../../../components/ui/Pane";
import { useBarInset } from "../../../components/ui/useBarInset";
import { isDuoDevice } from "../../../lib/device-type";
import * as Upstream from "../../../native/NativeScrollViewMarker";
import { useDeviceType } from "../../../native/native-layout-metrics";
import { FeedFade } from "../../aski/FeedFade";
import { useChatRow } from "../../chat/header";
import { useChatInView } from "../../chat/inView";
import { useKeepsPlace } from "../../chat/keepsPlace";
import { useReadingBack, useReadsBack } from "../../chat/readingBack";
import { headerEdges } from "../../edge/headerEdge";
import { ScreenVeils } from "../../edge/ScreenVeils";
import { useStageScrollView } from "../../home/stageScroll";
import { usePillFoot } from "../../home/pillPlace";
import { NoHeaderBand, StagePageContext, useFootRoom } from "../../home/state";
import { launchesNow, subscribeLaunch } from "../../send/launch";
import { useHomeSidebar } from "../home";

export * from "../../../native/NativeScrollViewMarker";

export function NativeScrollViewMarker(
  props: ComponentProps<typeof Upstream.NativeScrollViewMarker>,
) {
  const noBand = use(NoHeaderBand);
  const fromScreen = use(Upstream.NativeScrollEdgeEffectsContext);
  const page = use(StagePageContext);
  const sidebar = useHomeSidebar();
  // A page in the Duo's columns, not a sheet or the inspector over them.
  const duoPage = isDuoDevice(useDeviceType()) && use(PaneContext) === "content";
  const barBottom = useBarInset();
  const effects = headerEdges({
    home: noBand,
    duoPage,
    asked: props.scrollEdgeEffects ?? fromScreen,
  });
  const child = isValidElement<ScrollViewProps & { readonly ref?: Ref<ScrollViewInstance> }>(
    props.children,
  )
    ? props.children
    : null;
  const ref = useStageScrollView(page, child?.props.ref);
  const footRoom = useFootRoom() + usePillFoot();
  const ownPadding = StyleSheet.flatten(child?.props.contentContainerStyle)?.paddingBottom;
  // React Native stops a scroll at the view's own inset, 0 under UIKit's `automatic` one: T3's
  // list, put back to its rest, stood with Aski under the header.
  const children =
    noBand && child !== null
      ? cloneElement(child, {
          scrollToOverflowEnabled: true,
          ...(page === null
            ? {}
            : {
                ref,
                scrollsToTop: page.active,
                // One inset on every stage's scroll view, by hand as T3's list sets its own, so one
                // offset means one place. UIKit's `automatic` would add its own on top of a list's.
                contentInsetAdjustmentBehavior: "never",
                contentInset: { ...child.props.contentInset, top: page.inset },
                // T3's list opens at its own rest; a page of ours opens at the same.
                contentOffset: child.props.contentOffset ?? { x: 0, y: -page.inset },
                contentContainerStyle: [
                  child.props.contentContainerStyle,
                  typeof (ownPadding ?? 0) === "number"
                    ? { paddingBottom: Number(ownPadding ?? 0) + footRoom }
                    : null,
                ],
              }),
        })
      : props.children;
  const chat = useChatInView();
  const chatKey = chat === null ? undefined : `${chat.environmentId}:${chat.threadId}`;
  const place = useKeepsPlace(child?.props.ref, child?.props.onScroll ?? undefined, chatKey);
  const sending = useSyncExternalStore(
    subscribeLaunch,
    () => chatKey !== undefined && launchesNow().some((made) => made.threadKey === chatKey),
  );
  const reads = useReadsBack(
    chat?.threadId ?? null,
    {
      onScroll: place.onScroll,
      onScrollBeginDrag: child?.props.onScrollBeginDrag ?? undefined,
      onScrollEndDrag: child?.props.onScrollEndDrag ?? undefined,
      onMomentumScrollEnd: child?.props.onMomentumScrollEnd ?? undefined,
    },
    sending,
  );
  const kept =
    chat !== null && child !== null && !noBand
      ? cloneElement(child, { ...place, ...reads })
      : children;
  // Where the chat's row slides away as the person reads back, its blur rises with it.
  const readingBack = useReadingBack(chat?.threadId ?? "");
  const slides = useChatRow(chat?.threadId ?? "")?.own != null;
  const lifted = readingBack && slides;
  const scroll = (
    <Upstream.NativeScrollViewMarker {...props} scrollEdgeEffects={effects}>
      {kept}
    </Upstream.NativeScrollViewMarker>
  );
  // Around the marker, never inside it: the native marker takes its one child for the scroll view.
  const marker = chat === null ? scroll : <FeedFade chat={chat.threadId}>{scroll}</FeedFade>;
  // By value: a screen's options reach here cloned. Upstream never hides the top edge; we do.
  if (page !== null || effects?.top !== "hidden") return marker;
  return (
    <>
      {marker}
      <ScreenVeils bottom={noBand && !sidebar} barBottom={barBottom} lifted={lifted} />
    </>
  );
}
