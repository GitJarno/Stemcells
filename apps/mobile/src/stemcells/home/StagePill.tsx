// The stages, never scrolling away: under the header on a candybar phone, else at the home's foot
// (`pillPlace.ts`), on the Duo one bar with the search's button (`footSearch.ts`). A woken Cell's
// count takes it with a bump (`hops.ts`); a slept one's leap is caught: the pill gives under it
// and rebounds, like a hammock.

import { use, useEffect, useRef, useState } from "react";
import { View, type ViewInstance } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { SegmentedControl } from "../upstream/home";
import { BAR_GAP, BAR_LIFT } from "./footSearch";
import { bumpNow, pillStandsIn, useBump } from "./hops";
import { CATCH_GIVE, CATCH_RETURN, LIST_MOTION } from "./listMotion";
import { useOverKeyboard } from "./overKeyboard";
import { head } from "./head";
import { usePillOnTop, useStageRoom } from "./pillPlace";
import { SearchButton } from "./SearchButton";
import { StageGlass } from "./StageGlass";
import {
  HomeInFront,
  HomeSearching,
  HomeStageContext,
  HomeTabsContext,
  liftNotices,
  PILL_HEIGHT,
  PILL_ROOM,
  STAGE_ROOM,
} from "./state";

/** How much the pill grows round the segment a Cell lands in, at the bump's height. */
const BUMP = 0.04;
const BUMP_UP = { duration: LIST_MOTION.tick.duration * 0.35, easing: Easing.out(Easing.cubic) };
const BUMP_DOWN = {
  duration: LIST_MOTION.tick.duration * 0.65,
  easing: Easing.inOut(Easing.cubic),
};
/** How far the pill gives under a Cell caught in Asleep, points, and how it widens and flattens. */
const GIVE = 3;
const GIVE_WIDER = 0.02;
const GIVE_FLATTER = 0.05;

/** The stages, under the header's bar at `top` on a candybar phone, else at the home's foot. */
export function StagePill(props: { readonly top: number }) {
  const home = use(HomeTabsContext);
  const inFront = use(HomeInFront);
  const onTop = usePillOnTop();
  const { place, style } = useOverKeyboard();
  const bar = onTop ? "none" : place.bar;
  const lift = place.pill + (bar === "searching" ? 0 : PILL_ROOM) - place.notice;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Tell T3's undo notice, drawn outside the home, to stand over the stages at the foot.
  useEffect(() => (inFront && !onTop ? liftNotices(lift) : undefined), [inFront, lift, onTop]);
  const box = useRef<ViewInstance>(null);
  const stages = home?.options.map((option) => option.id).join(" ") ?? "";
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Tell the hops where the pill stands while it's in sight, so a moved Cell can fly to its segment.
  useEffect(
    () => (inFront ? pillStandsIn(box.current, stages.split(" ")) : undefined),
    [inFront, stages],
  );
  const bumped = useBump();
  // Landings before this pill stood are done: a pill drawn again bumps for none of them.
  const [landedBefore] = useState(() => bumpNow()?.count ?? 0);
  const [width, setWidth] = useState(0);
  const bump = useSharedValue(0);
  const caught = useSharedValue(0);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Bump the pill, or catch the Cell in Asleep, once on the UI thread as a Cell lands in a segment's count.
  useEffect(() => {
    if (bumped === null || bumped.count <= landedBefore) return;
    // From wherever a catch under way has it, so a second landing gives again without a jump.
    if (bumped.stage === "asleep")
      caught.set(withSequence(withTiming(1, CATCH_GIVE), withSpring(0, CATCH_RETURN)));
    else bump.set(withSequence(withTiming(1, BUMP_UP), withTiming(0, BUMP_DOWN)));
  }, [bumped, bump, caught, landedBefore]);
  const at = home === null || bumped === null ? -1 : stages.split(" ").indexOf(bumped.stage);
  const count = home?.options.length ?? 1;
  const middle = at < 0 ? width / 2 : (width * (at + 0.5)) / count;
  const bumping = useAnimatedStyle(() => {
    const grow = 1 + BUMP * bump.get();
    const give = caught.get();
    // On a candybar phone it goes up with the title, fading as it passes under the bar.
    const lift = onTop ? head.lift.get() : 0;
    const shown = Math.min(1, Math.max(0, 1 - (lift - STAGE_ROOM) / PILL_HEIGHT));
    return {
      opacity: shown,
      pointerEvents: shown < 0.5 ? "none" : "box-none",
      transform: [
        { translateY: GIVE * give - lift },
        { scaleX: grow * (1 + GIVE_WIDER * give) },
        { scaleY: grow * (1 - GIVE_FLATTER * give) },
      ],
    };
  });
  if (home === null) return null;
  const options = home.options.map(({ id, label, count }) => ({
    value: id,
    label: count > 0 ? `${label} ${count}` : label,
    count,
    accessibilityLabel: `${label}, ${count}`,
  }));
  return (
    <Animated.View
      pointerEvents={bar === "searching" ? "none" : "box-none"}
      accessibilityElementsHidden={bar === "searching"}
      style={[
        {
          position: "absolute",
          left: place.left,
          right: place.right,
          flexDirection: "row",
          alignItems: "center",
          gap: BAR_GAP,
          // The row's foot is the button's; the pill keeps its own place, centred on it.
          marginBottom: bar === "none" ? 0 : -BAR_LIFT,
          opacity: bar === "searching" ? 0 : 1,
        },
        onTop ? { top: props.top + STAGE_ROOM } : style,
      ]}
    >
      <Animated.View
        ref={box}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={[{ flex: 1, transformOrigin: [middle, "50%", 0] }, bumping]}
      >
        {bar === "none" ? (
          <SegmentedControl
            role="tab"
            options={options}
            selected={home.tab}
            onSelect={home.choose}
          />
        ) : (
          <StageGlass options={options} selected={home.tab} onSelect={home.choose} />
        )}
      </Animated.View>
      {bar === "none" ? null : <SearchButton />}
    </Animated.View>
  );
}

/** A stage's list's top: the same room over every stage's first row, the pill's too on top. */
export function StageTop() {
  const stage = use(HomeStageContext);
  const searching = use(HomeSearching);
  const room = useStageRoom();
  if (stage !== null) return <View style={{ height: room }} />;
  if (searching) return <View style={{ height: STAGE_ROOM }} />;
  return null;
}
