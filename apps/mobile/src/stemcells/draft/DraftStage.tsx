// A new chat's stage: the scene from the screen's top edge and the headline on its lower shore
// (`ascii/stage.ts`, the Mac's rule too). The scene holds its place whatever the room, its foot
// covered; while the keyboard leaves too little, the headline and options rise over it, as the
// Mac's do. On a screen too short for the headline the scene stays alone.

import { type ReactNode, useState } from "react";
import { useWindowDimensions, View } from "react-native";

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
  // The screen's whole height, which the keyboard doesn't change: the room follows the inset in
  // the same render, never a layout pass behind it.
  const [whole, setWhole] = useState(0);
  const [hero, setHero] = useState(0);
  const room = whole - props.bottomInset;
  const rise =
    props.short || whole === 0 || hero === 0
      ? 0
      : Math.min(layout.headline, Math.max(0, layout.headline + hero + FOOT - room));

  return (
    <NativeScrollEdgeEffectsContext value={NO_EDGES}>
      <View
        collapsable={false}
        onLayout={(event) => setWhole(event.nativeEvent.layout.height)}
        pointerEvents="box-none"
        style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}
      >
        <View
          collapsable={false}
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
            className="flex-1"
            contentInsetAdjustmentBehavior="never"
            contentContainerClassName="grow"
            keyboardShouldPersistTaps="handled"
            scrollEnabled={false}
            style={{ flex: 1 }}
            testID="new-task-hero-scroll"
          >
            <AskiStanding height={layout.scene} />
            {props.short ? null : (
              <View
                className="items-center"
                onLayout={(event) => setHero(event.nativeEvent.layout.height)}
                style={{ marginTop: layout.headline - layout.scene - rise, paddingBottom: FOOT }}
              >
                {props.children}
              </View>
            )}
          </ScreenScrollView>
        </View>
      </View>
    </NativeScrollEdgeEffectsContext>
  );
}
