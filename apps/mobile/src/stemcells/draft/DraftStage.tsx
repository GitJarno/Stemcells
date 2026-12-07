// A new chat's stage: the scene from the screen's top edge, the headline on its lower shore
// (`ascii/stage.ts`, the Mac's rule too). The keyboard moves the stage, never its layout: all of
// it rises as one on the composer's frames. Only where the headline and options can't stand
// between the bar and the composer do they step aside for upstream's composer row.

import { type ReactNode, useLayoutEffect, useState, useSyncExternalStore } from "react";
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
 * How far the stage rises so the options' foot stays `FOOT` above a room `inset` short of the
 * screen's `whole` height, never past the headline's own height. Nothing measured yet, no rise.
 */
export function stageRise(stage: {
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

/**
 * Whether the headline and options stand between the bar (`top`) and a composer `inset` above
 * the screen's foot. Only with the keyboard up: at rest the stage always stands, so the composer
 * row the short screen adds never keeps itself there.
 */
export function stageFits(stage: {
  readonly hero: number;
  readonly whole: number;
  readonly top: number;
  readonly inset: number;
  readonly keyboard: number;
}): boolean {
  if (stage.keyboard === 0 || stage.whole === 0 || stage.hero === 0) return true;
  return stage.hero + FOOT <= stage.whole - stage.top - stage.inset;
}

export function DraftStage(props: {
  /** What the bar takes from the screen's top. */
  readonly headerInset: number;
  /** What the composer and keyboard take from the screen's foot. */
  readonly bottomInset: number;
  /** Hears when the headline and options can't stand, for upstream's composer row to show. */
  readonly onShort: (short: boolean) => void;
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
  const short = !stageFits({
    hero,
    whole,
    top: props.headerInset,
    inset: props.bottomInset,
    keyboard: heard,
  });
  const { onShort } = props;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Upstream's composer draws its row from the screen's state; the fit is measured here, and told before paint so the row and the stage change in one frame.
  useLayoutEffect(() => {
    onShort(short);
  }, [onShort, short]);
  const { height: keyboard } = useReanimatedKeyboardAnimation();
  const foot = useAnimatedStyle(() => ({ bottom: resting - keyboard.value }), [resting]);
  const rise = useAnimatedStyle(
    () => ({
      transform: [
        {
          translateY: short
            ? 0
            : -stageRise({
                headline: layout.headline,
                hero,
                whole,
                inset: resting - keyboard.value,
              }),
        },
      ],
    }),
    [layout.headline, hero, whole, resting, short],
  );
  const standing = useAnimatedStyle(
    () => ({ opacity: withTiming(short ? 0 : 1, short ? LEAVE : ENTER) }),
    [short],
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
            <Animated.View style={rise}>
              <AskiStanding height={layout.scene} />
            </Animated.View>
            {/* Kept while it steps aside, so its height is known when the keyboard comes again. */}
            <Animated.View
              accessibilityElementsHidden={short}
              className="items-center"
              importantForAccessibility={short ? "no-hide-descendants" : "auto"}
              onLayout={(event) => setHero(event.nativeEvent.layout.height)}
              pointerEvents={short ? "none" : "auto"}
              style={[
                { marginTop: layout.headline - layout.scene, paddingBottom: FOOT },
                rise,
                standing,
              ]}
            >
              {props.children}
            </Animated.View>
          </ScreenScrollView>
        </Animated.View>
      </View>
    </NativeScrollEdgeEffectsContext>
  );
}
