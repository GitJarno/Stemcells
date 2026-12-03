// A new chat's stage: the scene from the screen's top edge and the headline on its lower shore
// (`ascii/stage.ts`, the Mac's rule too). The scene holds its place, its foot covered; while the
// keyboard leaves too little room, the headline and options rise over it on the frames the
// composer rides. On a screen too short for the headline the scene stays alone.

import { type ReactNode, useState, useSyncExternalStore } from "react";
import { useWindowDimensions, View } from "react-native";
import { useKeyboardState, useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import Animated, { useAnimatedStyle, withTiming } from "react-native-reanimated";

import { stageLayout } from "../../../../web/src/stemcells/ascii/stage.ts";
import { AskiStanding } from "../aski/AskiStanding";
import { useChatInView } from "../chat/inView";
import { ENTER, LEAVE } from "../home/listMotion";
import { launchesNow, subscribeLaunch } from "../send/launch";
import { NativeScrollEdgeEffectsContext, ScreenScrollView } from "../upstream/draft";

/** Air under the options, so the last one never meets the composer. */
const FOOT = 16;
const NO_EDGES = { top: "hidden", bottom: "hidden", left: "hidden", right: "hidden" } as const;

/**
 * How far the headline and options rise so their foot stays `FOOT` above a room `inset` short of
 * the screen's `whole` height, never past the scene's top. Nothing measured yet, nothing rises.
 */
export function heroRise(stage: {
  readonly headline: number;
  readonly hero: number;
  readonly whole: number;
  readonly inset: number;
}): number {
  "worklet";
  if (stage.whole === 0 || stage.hero === 0) return 0;
  const room = stage.whole - stage.inset;
  return Math.min(stage.headline, Math.max(0, stage.headline + stage.hero + FOOT - room));
}

export function DraftStage(props: {
  /** What the composer and keyboard take from the screen's foot. */
  readonly bottomInset: number;
  /** Too short for the headline: upstream's rule, which also moves its controls to the composer. */
  readonly short: boolean;
  readonly children: ReactNode;
}) {
  const layout = stageLayout(useWindowDimensions().height);
  // Sent, the stage goes while the words stand, so its chat takes over from a clear screen.
  const chat = useChatInView();
  const key = chat === null ? null : `${chat.environmentId}:${chat.threadId}`;
  const sent = useSyncExternalStore(subscribeLaunch, () =>
    launchesNow().some((made) => made.threadKey === key),
  );
  const shown = useAnimatedStyle(
    () => ({ opacity: withTiming(sent ? 0 : 1, sent ? LEAVE : ENTER) }),
    [sent],
  );
  // The screen's whole height, which the keyboard doesn't change.
  const [whole, setWhole] = useState(0);
  const [hero, setHero] = useState(0);
  // React hears the keyboard's height as it starts up and once it is down, never between, so the
  // keyboard's part of the inset comes from the frames the composer rides (`KeyboardStickyView`).
  const heard = useKeyboardState((state) => state.height);
  const resting = props.bottomInset - heard;
  const { height: keyboard } = useReanimatedKeyboardAnimation();
  const foot = useAnimatedStyle(() => ({ bottom: resting - keyboard.value }), [resting]);
  const lift = useAnimatedStyle(
    () => ({
      transform: [
        {
          translateY: -heroRise({
            headline: layout.headline,
            hero,
            whole,
            inset: resting - keyboard.value,
          }),
        },
      ],
    }),
    [layout.headline, hero, whole, resting],
  );

  return (
    <NativeScrollEdgeEffectsContext value={NO_EDGES}>
      <View
        collapsable={false}
        onLayout={(event) => setWhole(event.nativeEvent.layout.height)}
        pointerEvents="box-none"
        style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}
      >
        <Animated.View
          collapsable={false}
          style={[
            { position: "absolute", top: 0, left: 0, right: 0, overflow: "hidden" },
            foot,
            shown,
          ]}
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
              <Animated.View
                className="items-center"
                onLayout={(event) => setHero(event.nativeEvent.layout.height)}
                style={[{ marginTop: layout.headline - layout.scene, paddingBottom: FOOT }, lift]}
              >
                {props.children}
              </Animated.View>
            )}
          </ScreenScrollView>
        </Animated.View>
      </View>
    </NativeScrollEdgeEffectsContext>
  );
}
