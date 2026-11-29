// A new chat's stage: the scene from the screen's top edge, under the bar's buttons, and the
// headline with its options on the scene's lower shore (`ascii/stage.ts`, the Mac's rule too).
// While the keyboard leaves too little room the stack rides up with it; on a screen too short for
// the headline the scene stays alone, the koi still answering what you type.

import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { Platform, type ScrollViewInstance, useWindowDimensions, View } from "react-native";

import { stageLayout } from "../../../../web/src/stemcells/ascii/stage.ts";
import { AskiStanding } from "../aski/AskiStanding";
import { NativeScrollEdgeEffectsContext, ScreenScrollView } from "../upstream/draft";

/** Air under the options, so the last one never meets the composer. */
const FOOT = 16;
const NO_EDGES = { top: "hidden", bottom: "hidden", left: "hidden", right: "hidden" } as const;

export function DraftStage(props: {
  /** What the composer and keyboard take from the screen's foot. */
  readonly bottomInset: number;
  /** Too short for the headline: upstream's rule, which also moves its controls to the composer. */
  readonly short: boolean;
  readonly children: ReactNode;
}) {
  const layout = stageLayout(useWindowDimensions().height);
  const scroll = useRef<ScrollViewInstance>(null);
  const [room, setRoom] = useState(0);
  const [hero, setHero] = useState(0);
  const overflow =
    props.short || room === 0 || hero === 0 ? 0 : layout.headline + hero + FOOT - room;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Keeps the options in sight above the keyboard: the scroll view's offset is UIKit's.
  useLayoutEffect(() => {
    scroll.current?.scrollTo({ y: Math.max(0, overflow), animated: false });
  }, [overflow]);

  return (
    <NativeScrollEdgeEffectsContext value={NO_EDGES}>
      <View
        collapsable={false}
        onLayout={(event) => setRoom(event.nativeEvent.layout.height)}
        style={{
          position: "absolute",
          top: 0,
          bottom: props.bottomInset,
          left: 0,
          right: 0,
          overflow: "hidden",
        }}
      >
        <ScreenScrollView
          ref={scroll}
          alwaysBounceVertical={false}
          className="flex-1"
          contentInsetAdjustmentBehavior="never"
          contentContainerClassName="grow"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
          keyboardShouldPersistTaps="handled"
          scrollEnabled={!props.short && overflow > 0}
          showsVerticalScrollIndicator={false}
          style={{ flex: 1 }}
          testID="new-task-hero-scroll"
        >
          <AskiStanding height={layout.scene} />
          {props.short ? null : (
            <View
              className="items-center"
              onLayout={(event) => setHero(event.nativeEvent.layout.height)}
              style={{ marginTop: layout.headline - layout.scene, paddingBottom: FOOT }}
            >
              {props.children}
            </View>
          )}
        </ScreenScrollView>
      </View>
    </NativeScrollEdgeEffectsContext>
  );
}
