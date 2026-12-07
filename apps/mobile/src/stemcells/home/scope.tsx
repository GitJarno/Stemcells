// The status capsule in the home's header: Project (`picks.ts`), Machines, and active Plan discs.
// When plans overflow, it scrolls horizontally on the UI thread with selection haptics and bleeds
// only into the glass's right edge. T3's workspace toolbar hands its trailing items here.

import * as Haptics from "expo-haptics";
import { type ReactElement, useEffect, useState } from "react";
import { View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, {
  cancelAnimation,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDecay,
  withSpring,
} from "react-native-reanimated";

import { activePlans } from "../limits/kit";
import { PlanDisc } from "../limits/PlanRing";
import { usePlans } from "../limits/usePlans";
import { useKnownMachines } from "../machines/known";
import { MachinesFace } from "../machines/MachinesFace";
import { ProjectMark } from "../project/ProjectMark";
import { buildHomeProjectScopes } from "../upstream/cells";
import { useHasLimits, useNowMinuteMs } from "../upstream/limits";
import {
  Menu,
  SymbolView,
  Toolbar,
  useHomeHeaderWidth,
  useHomeListOptions,
  useProjects,
  useUprightPhone,
} from "../upstream/home";
import { inEffect, toggled } from "./picks";
import {
  PILL_END_PADDING,
  PILL_GAP,
  PILL_PLAN,
  PILL_RIGHT_BLEED,
  PILL_STEP,
  pillLayout,
  pillMaxWidth,
  pillTickIndex,
} from "./pill";
import { holdSkyAnchor, movedSkyAnchor } from "./skyAnchor";
import { setPicks, usePicks } from "./usePicks";

const ALL = "all";

/**
 * On an upright iPhone UIKit sets its search button in the same glass, a wide step after ours:
 * taken back, the button stands as far from our last face as our faces stand from each other.
 */
const BEFORE_SEARCH = -8;

const SNAP_SPRING = { damping: 24, stiffness: 320, mass: 0.7 } as const;

const fireSelectionTick = () => {
  void Haptics.selectionAsync();
};

/**
 * UI-thread horizontal scroller inside the glass pill: avoids UIScrollView inside UINavigationBar
 * (which asserts in RNScreens' ScrollViewMarker), bleeds only into the pill's curved right edge,
 * and fires selection haptics across drag and momentum glide.
 */
function ScrollableFaces(props: {
  readonly width: number;
  readonly contentWidth: number;
  readonly maxScroll: number;
  readonly rightBleed: number;
  readonly endPadding: number;
  readonly marginRight: number;
  readonly children: ReactElement;
}) {
  const offset = useSharedValue(0);
  const startOffset = useSharedValue(0);
  const limit = useSharedValue(props.maxScroll);
  const interacting = useSharedValue(false);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keeps the UI-thread scroll limit aligned with live plan counts and column resizes
  useEffect(() => {
    limit.set(props.maxScroll);
    if (offset.get() > props.maxScroll) offset.set(props.maxScroll);
  }, [limit, offset, props.maxScroll]);

  useAnimatedReaction(
    () => pillTickIndex(offset.get(), limit.get(), PILL_STEP),
    (tick, previous) => {
      if (previous === null || tick === previous) return;
      if (interacting.get()) runOnJS(fireSelectionTick)();
    },
  );

  const [pan] = useState(() =>
    Gesture.Pan()
      .activeOffsetX([-5, 5])
      .failOffsetY([-14, 14])
      .onStart(() => {
        cancelAnimation(offset);
        startOffset.set(offset.get());
        interacting.set(true);
      })
      .onUpdate((event) => {
        const max = limit.get();
        const raw = startOffset.get() - event.translationX;
        const next = raw < 0 ? raw * 0.28 : raw > max ? max + (raw - max) * 0.28 : raw;
        offset.set(next);
      })
      .onEnd((event) => {
        const max = limit.get();
        const current = offset.get();
        if (current < 0 || current > max) {
          offset.set(
            withSpring(current < 0 ? 0 : max, SNAP_SPRING, () => {
              interacting.set(false);
            }),
          );
          return;
        }
        offset.set(
          withDecay(
            {
              velocity: -event.velocityX,
              clamp: [0, max],
              deceleration: 0.994,
              rubberBandEffect: true,
              rubberBandFactor: 0.55,
            },
            () => {
              interacting.set(false);
            },
          ),
        );
      }),
  );

  const trackStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -offset.get() }],
  }));

  return (
    <GestureHandlerRootView
      style={{
        height: 36,
        width: props.width,
        overflow: "hidden",
        marginRight: props.marginRight,
        borderTopRightRadius: props.rightBleed > 0 ? 18 : 0,
        borderBottomRightRadius: props.rightBleed > 0 ? 18 : 0,
      }}
    >
      <GestureDetector gesture={pan}>
        <Animated.View
          className="h-9 flex-row items-center"
          style={[
            {
              gap: PILL_GAP,
              paddingRight: props.endPadding,
              width: props.contentWidth + props.endPadding,
            },
            trackStyle,
          ]}
        >
          {props.children}
        </Animated.View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

/**
 * The capsule's own component, so live limit updates redraw inside the glass without rebuilding
 * UIKit's native toolbar item. Caps width from the header bar so the wordmark stays clear, bleeds
 * overflowing discs into the right edge of the glass (never the left), and ticks with subtle
 * haptics as you scroll.
 */
function StatusCapsule(props: {
  readonly folder: ReactElement;
  readonly hasBattery: boolean;
  readonly hasLimits: boolean;
  readonly barWidth: number;
  readonly searchFollows: boolean;
}) {
  const now = useNowMinuteMs();
  const { plans, ring } = usePlans(now, null);
  const shown = props.hasLimits ? activePlans(plans, ring) : [];
  const maxWidth = pillMaxWidth(props.barWidth, props.searchFollows);
  const layout = pillLayout({
    hasBattery: props.hasBattery,
    planCount: shown.length,
    maxWidth,
  });

  const faces = (
    <>
      {props.folder}
      {props.hasBattery ? <MachinesFace /> : null}
      {shown.map((plan) => (
        <PlanDisc key={plan.account.key} plan={plan} now={now} slotWidth={PILL_PLAN} />
      ))}
    </>
  );

  if (!layout.overflows) {
    return (
      <View
        className="h-9 flex-row items-center"
        style={{ gap: PILL_GAP, marginRight: props.searchFollows ? BEFORE_SEARCH : 0 }}
      >
        {faces}
      </View>
    );
  }

  // Only the right edge bleeds toward the glass pill's inner curve (or toward the trailing search
  // button on an upright phone); the left edge keeps its crisp inset beside the folder icon.
  const rightBleed = props.searchFollows ? 0 : PILL_RIGHT_BLEED;
  const endPadding = rightBleed > 0 ? PILL_END_PADDING : 0;

  return (
    <ScrollableFaces
      width={layout.width}
      contentWidth={layout.contentWidth}
      maxScroll={layout.maxScroll + endPadding}
      rightBleed={rightBleed}
      endPadding={endPadding}
      marginRight={props.searchFollows ? BEFORE_SEARCH : -rightBleed}
    >
      {faces}
    </ScrollableFaces>
  );
}

export function useHomeScopeItems(): ReactElement[] {
  // The discs stay when a chat stands beside the home: the capsule is the fleet's.
  const hasLimits = useHasLimits();
  const barWidth = useHomeHeaderWidth();
  const searchFollows = useUprightPhone() === "phone";
  const projects = useProjects();
  const machines = useKnownMachines();
  const { options } = useHomeListOptions(new Set(machines.map((machine) => machine.id)));
  const picks = usePicks();
  const machineIds = machines.map((machine) => String(machine.id));
  const pickedMachines = inEffect(picks.machines, machineIds);
  // Keys from every machine's projects, so a pick holds as machines are ticked.
  const scopes = buildHomeProjectScopes({
    projects,
    environmentId: null,
    projectGroupingMode: options.projectGroupingMode,
  });
  const listed = scopes.filter(
    (scope) =>
      pickedMachines.length === 0 ||
      scope.projectRefs.some((ref) => pickedMachines.includes(String(ref.environmentId))),
  );
  const listedKeys = listed.map((scope) => scope.key);
  // A project on none of the machines picked narrows nothing, as the home reads it.
  const pickedProjects = inEffect(picks.projects, listedKeys);
  const chosen = listed.filter((scope) => pickedProjects.includes(scope.key));

  const folder = (
    <Menu
      title="Projects"
      // Ticking leaves the menu open for the next tick; "All" closes it, being done.
      actions={[
        {
          id: ALL,
          title: "All projects",
          state: chosen.length === 0 ? "on" : "off",
          attributes: { keepsMenuPresented: false },
        },
        ...listed.map((scope) => ({
          id: scope.key,
          title: scope.title,
          state: pickedProjects.includes(scope.key) ? ("on" as const) : ("off" as const),
          attributes: { keepsMenuPresented: true },
        })),
      ]}
      onPressAction={({ nativeEvent }) => {
        const id = nativeEvent.event;
        setPicks((now) => ({
          ...now,
          projects: id === ALL ? [] : toggled(inEffect(now.projects, listedKeys), id, listedKeys),
        }));
      }}
      accessibilityLabel={
        chosen.length === 0
          ? "All projects"
          : `Projects: ${chosen.map((scope) => scope.title).join(", ")}`
      }
      accessibilityRole="button"
    >
      {/* The sun and the moon stand behind this one (`skyAnchor.ts`). */}
      <View
        ref={holdSkyAnchor}
        onLayout={movedSkyAnchor}
        className="h-9 w-8 items-center justify-center"
      >
        {chosen.length === 0 ? (
          <SymbolView name="folder" size={18} tintColorClassName="accent-icon" />
        ) : (
          <View className="flex-row items-center">
            {chosen.slice(0, 2).map((scope, index) => (
              <View key={scope.key} style={index > 0 ? { marginLeft: -6 } : undefined}>
                <ProjectMark project={scope.representative} size={chosen.length > 1 ? 18 : 22} />
              </View>
            ))}
          </View>
        )}
      </View>
    </Menu>
  );

  // One item, so all faces stand in one glass whatever UIKit does between its own bar items, and
  // a face that comes or goes resizes that glass up to its cap instead of leaving a slot.
  return [
    <Toolbar.Custom key="capsule">
      <StatusCapsule
        folder={folder}
        hasBattery={machines.length > 0}
        hasLimits={hasLimits}
        barWidth={barWidth}
        searchFollows={searchFollows}
      />
    </Toolbar.Custom>,
  ];
}
