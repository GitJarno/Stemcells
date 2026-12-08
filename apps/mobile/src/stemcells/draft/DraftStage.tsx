// A new chat's stage: the scene from the screen's top edge, the headline on its lower shore
// (`ascii/stage.ts`, the Mac's rule too). Typing hands the stage to the pond on the keyboard's own
// frames (`stageMotion.ts`): the question fades, the chips settle on the composer, and the scene
// holds still. Only a screen with no room even for the chips gives its pickers to the composer.

import { type ReactNode, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { useWindowDimensions, View } from "react-native";
import {
  KeyboardController,
  useKeyboardState,
  useReanimatedKeyboardAnimation,
} from "react-native-keyboard-controller";
import Animated, { useAnimatedStyle, withDelay, withTiming } from "react-native-reanimated";

import { stageLayout } from "../../../../web/src/stemcells/ascii/stage.ts";
import { AskiStanding } from "../aski/AskiStanding";
import { useChatInView } from "../chat/inView";
import { ENTER, LEAVE } from "../home/listMotion";
import { launchesNow, subscribeLaunch } from "../send/launch";
import {
  NativeScrollEdgeEffectsContext,
  ScreenScrollView,
  useComposerBottomInset,
} from "../upstream/draft";
import { StagePartsContext } from "./stageParts";
import { chipsFit, chipsShift, composerTop, FOOT, sceneRise, type StageFrame } from "./stageMotion";

const NO_EDGES = { top: "hidden", bottom: "hidden", left: "hidden", right: "hidden" } as const;
/** The casual chat's line stands this far under the chips: its margin and the row's gap. */
const CASUAL_AIR = 14;

export function DraftStage(props: {
  /** What the bar takes from the screen's top. */
  readonly headerInset: number;
  /** What the composer and keyboard take from the screen's foot, as upstream measures it. */
  readonly bottomInset: number;
  /** Hears when even the chips can't stand, for upstream's composer row to show. */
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
  // The screen's whole height, which the keyboard doesn't change, and the parts' measures.
  const [whole, setWhole] = useState(0);
  const [hero, setHero] = useState(0);
  const [row, setRow] = useState({ at: 0, height: 0 });
  const [casualAt, setCasualAt] = useState<number | null>(null);
  const [project, setProject] = useState(0);
  const chips =
    casualAt !== null && casualAt > 0 && casualAt < row.height ? casualAt - CASUAL_AIR : row.height;
  // React hears the keyboard's height as it starts up and once it is down, never between, so the
  // keyboard's own frames come from the values the composer rides (`KeyboardStickyView`).
  const heard = useKeyboardState((state) => state.height);
  const giveBack = useComposerBottomInset();
  const still: Omit<StageFrame, "keyboard" | "share"> = {
    whole,
    headline: layout.headline,
    hero,
    chipsAt: row.at,
    chips,
    project,
    rest: props.bottomInset - heard,
    giveBack,
    heard,
  };
  const short = !chipsFit({ ...still, keyboard: heard, share: 1 }, props.headerInset);
  const { onShort } = props;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Upstream's composer draws its row from the screen's state; the fit is measured here, and told before paint so the row and the stage change in one frame.
  useLayoutEffect(() => {
    onShort(short);
  }, [onShort, short]);
  // The keyboard's own frames and progress, on the UI thread: React hears of it a few frames late.
  const { height: keyboard, progress } = useReanimatedKeyboardAnimation();
  const unmeasured = props.bottomInset;
  // Each style reads the keyboard's values itself: Reanimated runs a style again only for the
  // shared values its own closure holds, not those a helper it calls reads.
  const at = (height: number, share: number): StageFrame => {
    "worklet";
    return { ...still, keyboard: -height, share };
  };
  // The stage ends at the composer's top, so nothing of it stands under the pill.
  const foot = useAnimatedStyle(() => {
    const now = at(keyboard.value, progress.value);
    return { bottom: now.whole === 0 ? unmeasured : now.whole - composerTop(now) };
  });
  // Standing aside, the scene stays where it is.
  const rise = useAnimatedStyle(() => ({
    transform: [{ translateY: short ? 0 : -sceneRise(at(keyboard.value, progress.value)) }],
  }));
  // The keyboard's values may jump to where it is going as it starts, with UIKit carrying the
  // change on its curve, so what fades keeps its own time: one part leaves, then the other comes.
  const headline = useAnimatedStyle(() => ({
    opacity:
      keyboard.value < -1 ? withTiming(0, LEAVE) : withDelay(LEAVE.duration, withTiming(1, ENTER)),
  }));
  const projectLine = useAnimatedStyle(() => ({
    opacity:
      keyboard.value < -1 ? withDelay(LEAVE.duration, withTiming(1, ENTER)) : withTiming(0, LEAVE),
  }));
  const chipsMove = useAnimatedStyle(() => ({
    transform: [{ translateY: chipsShift(at(keyboard.value, progress.value)) }],
  }));
  const standing = useAnimatedStyle(
    () => ({ opacity: withTiming(short ? 0 : 1, short ? LEAVE : ENTER) }),
    [short],
  );
  const parts = {
    headline,
    chips: chipsMove,
    casual: headline,
    project: projectLine,
    typing: heard > 0 && !short,
    placeChips: (at: number, height: number) => setRow({ at, height }),
    placeCasual: setCasualAt,
    placeProject: setProject,
  };

  return (
    <NativeScrollEdgeEffectsContext value={NO_EDGES}>
      <View
        collapsable={false}
        onLayout={(event) => setWhole(event.nativeEvent.layout.height)}
        // A touch on the stage puts the keyboard away. The composer is a native editor React
        // Native's ScrollView doesn't know is focused, so its own tap-away never fires.
        onTouchEnd={
          heard > 0 ? () => void KeyboardController.dismiss({ animated: true }) : undefined
        }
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
              <StagePartsContext value={parts}>{props.children}</StagePartsContext>
            </Animated.View>
          </ScreenScrollView>
        </Animated.View>
      </View>
    </NativeScrollEdgeEffectsContext>
  );
}
