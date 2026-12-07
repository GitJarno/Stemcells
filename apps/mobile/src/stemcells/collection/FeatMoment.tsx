// Unified celebration pill on iPhone & iPhone Duo: arrives inside native `GlassSurface`
// matching `Toast`, hinge-safe (anchored top-center of the active pane on unfolded Duo,
// top-center below safe area on folded phone), with a 3-beat choreographed Cell hop and
// single-pass rim sheen. Obeys `stemcells/docs/motion.md` and `stemcells/docs/progression.md`.

import * as Haptics from "expo-haptics";
import { useEffect, useEffectEvent, useLayoutEffect, useState } from "react";
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  cancelAnimation,
  Easing,
  FadeInUp,
  FadeOutUp,
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FullWindowOverlay } from "react-native-screens";

import { cellNameOf, clockSeconds, moment } from "../cell/kit";
import {
  GlassSurface,
  openCollection,
  useControlTheme,
  useNativeLayoutMetrics,
} from "../upstream/collection";
import { AppText } from "../upstream/disk";
import type { MachineConnection } from "../upstream/machines";
import { useCellDriver, useLookOf } from "./CellMini";
import { CellStill } from "./CellStill";
import { providerTintOf, withAlpha } from "./hues";
import {
  type Celebration,
  COLLECTION,
  featName,
  featSaid,
  noticeCopy,
  type NoticeTier,
  PROGRESSION,
  RARITY_NAMES,
  toggled,
  wornIdOf,
} from "./kit";
import { markSeen, wear } from "./read";

const DWELL_MS: Readonly<Record<NoticeTier, number>> = {
  moment: 3_800,
  milestone: 5_000,
  base: 6_000,
};

/** A Cell with no chat: a feat or rollup no single Cell alone did. */
const STAND_IN = "collection";

const SWIPE = { duration: 160, reduceMotion: ReduceMotion.System };
const ARRIVES = FadeInUp.duration(200)
  .easing(Easing.out(Easing.cubic))
  .reduceMotion(ReduceMotion.System);
const LEAVES = FadeOutUp.duration(150)
  .easing(Easing.in(Easing.cubic))
  .reduceMotion(ReduceMotion.System);

export function FeatMoment(props: {
  readonly environmentId: string;
  readonly connection: MachineConnection | null;
  readonly celebration: Celebration;
  /** What the Cell that did it wears by the person's choice. */
  readonly worn: readonly string[];
  readonly onDone: () => void;
}) {
  const card = <Pill {...props} />;
  return Platform.OS === "ios" ? <FullWindowOverlay>{card}</FullWindowOverlay> : card;
}

function Pill(props: Parameters<typeof FeatMoment>[0]) {
  const { environmentId, connection, celebration, onDone } = props;
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const metrics = useNativeLayoutMetrics();
  const { colorScheme } = useControlTheme();
  const reduced = useReducedMotion();

  const threadId =
    celebration.kind === "feat"
      ? (celebration.standing.state.earned?.threadId ?? null)
      : celebration.kind === "notice"
        ? celebration.notice.threadId
        : celebration.top.threadId;

  const driverFromNotice =
    celebration.kind === "notice"
      ? celebration.notice.driver
      : celebration.kind === "rollup"
        ? celebration.top.driver
        : null;

  const cellDriver = useCellDriver(environmentId, threadId);
  const driver = driverFromNotice ?? cellDriver;
  const own = useLookOf(threadId ?? STAND_IN);
  const name = threadId === null ? null : cellNameOf(threadId);
  const look = threadId === null ? [] : own;

  const wornId =
    celebration.kind === "feat" ? wornIdOf(celebration.standing.feat.reward) : undefined;
  const wearing = wornId !== undefined && props.worn.includes(wornId);
  const [putOnDone, setPutOnDone] = useState(false);

  const tint = providerTintOf(driver, celebration.tier);

  // Copy derived cleanly into two crisp lines + trailing chip.
  const copy = (() => {
    if (celebration.kind === "feat") {
      const { feat } = celebration.standing;
      return {
        eyebrow: COLLECTION.rarityFeat(RARITY_NAMES[feat.rarity]),
        title: featName(feat),
        story: featSaid(feat, name),
        chip: wornId !== undefined && threadId !== null && !wearing && !putOnDone ? "Wear" : "View",
      };
    }
    if (celebration.kind === "rollup") {
      const topCopy = noticeCopy(celebration.top, name);
      return {
        eyebrow: PROGRESSION.whileAwayEyebrow,
        title: PROGRESSION.whileAwayTitle(celebration.count),
        story: PROGRESSION.whileAwayStory(topCopy.title),
        chip: `+${celebration.count}`,
      };
    }
    return noticeCopy(celebration.notice, name);
  })();

  const seenIds: readonly string[] =
    celebration.kind === "rollup" ? celebration.ids : [celebration.id];

  // Single-pass hop (4 beats) and single-pass rim sheen (520ms) — zero idle loops.
  const hopY = useSharedValue(0);
  const sheenX = useSharedValue(-160);
  const dwell = DWELL_MS[celebration.tier];

  const arrived = useEffectEvent(() => {
    if (connection !== null) markSeen(environmentId, connection, seenIds);
    if (threadId !== null && !reduced) moment(threadId, "feat", clockSeconds());
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (celebration.tier !== "moment") {
      setTimeout(() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
      }, 65);
    }
    AccessibilityInfo.announceForAccessibility(`${copy.eyebrow}: ${copy.title}`);
  });
  const stayed = useEffectEvent(() => onDone());

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Mark celebration seen, play one-shot haptics/hop/sheen once on arrival, and auto-dismiss after its tier dwell.
  useEffect(() => {
    arrived();
    if (!reduced) {
      hopY.set(
        withSequence(
          withTiming(2, { duration: 60 }),
          withTiming(-6, { duration: 120, easing: Easing.out(Easing.cubic) }),
          withTiming(0, { duration: 150, easing: Easing.inOut(Easing.cubic) }),
        ),
      );
      if (celebration.tier !== "moment") {
        sheenX.set(
          withDelay(40, withTiming(420, { duration: 520, easing: Easing.out(Easing.cubic) })),
        );
      }
    }
    const leave = setTimeout(() => stayed(), dwell);
    return () => clearTimeout(leave);
  }, [dwell, hopY, reduced, sheenX, celebration.tier]);

  const asideX = useSharedValue(0);
  const asideY = useSharedValue(0);
  const width = useSharedValue(360);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Cancel gesture/entrance animations on unmount.
  useLayoutEffect(
    () => () => {
      cancelAnimation(asideX);
      cancelAnimation(asideY);
      cancelAnimation(hopY);
      cancelAnimation(sheenX);
    },
    [asideX, asideY, hopY, sheenX],
  );

  // Swipe left/right or flick up to dismiss, matching Toast.tsx ergonomics.
  const swipe = usePanGesture({
    activeOffsetX: [-10, 10],
    activeOffsetY: [-10, 999],
    onUpdate: (event) => {
      asideX.set(event.translationX);
      asideY.set(Math.min(0, event.translationY));
    },
    onDeactivate: (event) => {
      const flickUp = event.translationY < -28 || event.velocityY < -500;
      const thrownX =
        Math.abs(event.translationX) > width.value * 0.25 ||
        (Math.abs(event.velocityX) > 750 && event.translationX * event.velocityX > 0);
      if (!event.canceled && flickUp) {
        asideY.set(
          withTiming(-110, SWIPE, (finished) => {
            if (finished) runOnJS(onDone)();
          }),
        );
      } else if (!event.canceled && thrownX) {
        const dir = Math.sign(event.translationX || event.velocityX);
        asideX.set(
          withTiming(dir * (width.value + 32), SWIPE, (finished) => {
            if (finished) runOnJS(onDone)();
          }),
        );
      } else {
        asideX.set(withTiming(0, SWIPE));
        asideY.set(withTiming(0, SWIPE));
      }
    },
  });

  const swipedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: asideX.value }, { translateY: asideY.value }],
  }));
  const hopStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: hopY.value }],
  }));
  const sheenStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: sheenX.value }, { skewX: "-18deg" }],
  }));

  // Hinge-safe Duo placement: on unfolded Duo (wide with hinge), anchor inside the right pane
  // so the pill never straddles the center fold.
  const unfoldedDuo = metrics?.hasHinge === true && metrics.horizontalSizeClass === "regular";
  const topOffset = Math.max(insets.top, 10) + 8;
  const anchorStyle: ViewStyle = unfoldedDuo
    ? {
        position: "absolute",
        top: topOffset,
        left: Math.round(window.width / 2) + 12,
        right: 12,
        alignItems: "center",
      }
    : {
        position: "absolute",
        top: topOffset,
        left: 12,
        right: 12,
        alignItems: "center",
      };

  const borderRadius = Platform.OS === "ios" ? 28 : 20;
  const canWear =
    celebration.kind === "feat" &&
    wornId !== undefined &&
    threadId !== null &&
    !wearing &&
    !putOnDone &&
    connection !== null;

  const scene =
    celebration.kind === "feat" && celebration.standing.feat.reward.kind === "act"
      ? `act/${celebration.standing.feat.reward.id}`
      : undefined;

  return (
    <View pointerEvents="box-none" style={anchorStyle}>
      <Animated.View
        entering={ARRIVES}
        exiting={LEAVES}
        pointerEvents="box-none"
        className="w-full max-w-[380px]"
        onLayout={(event) => width.set(event.nativeEvent.layout.width)}
        onAccessibilityEscape={onDone}
      >
        <GestureDetector gesture={swipe}>
          <Animated.View
            collapsable={false}
            style={[
              swipedStyle,
              {
                borderRadius,
                shadowColor: "#000000",
                shadowOpacity: colorScheme === "dark" ? 0.34 : 0.14,
                shadowRadius: 16,
                shadowOffset: { width: 0, height: 6 },
                elevation: 10,
              },
            ]}
          >
            <GlassSurface
              chrome={Platform.OS === "ios" && colorScheme === "dark" ? "none" : undefined}
              tintColor={Platform.OS === "ios" ? null : undefined}
              className="overflow-hidden"
              style={{
                borderRadius,
                borderWidth: 1,
                borderColor: withAlpha(tint, celebration.tier === "moment" ? 0.28 : 0.46),
              }}
            >
              {/* Single-pass specular glint for Tier 2/3 notices */}
              {celebration.tier !== "moment" && !reduced ? (
                <Animated.View
                  pointerEvents="none"
                  style={[
                    {
                      position: "absolute",
                      top: 0,
                      bottom: 0,
                      width: 72,
                      backgroundColor: withAlpha(tint, 0.16),
                    },
                    sheenStyle,
                  ]}
                />
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${copy.eyebrow}. ${copy.title}. ${copy.story}`}
                onPress={() => {
                  onDone();
                  openCollection();
                }}
                className="flex-row items-center gap-2.5 py-2.5 pl-2.5 pr-3 active:opacity-85"
              >
                <View
                  className="size-11 items-center justify-center rounded-2xl"
                  style={{
                    backgroundColor: withAlpha(tint, celebration.tier === "base" ? 0.2 : 0.12),
                    borderWidth: 1,
                    borderColor: withAlpha(tint, 0.3),
                  }}
                >
                  <Animated.View style={hopStyle}>
                    <CellStill
                      name={threadId ?? STAND_IN}
                      look={wornId === undefined ? look : [wornId, ...look]}
                      provider={driver}
                      points={2.5}
                      scene={scene}
                    />
                  </Animated.View>
                </View>
                <View className="min-w-0 flex-1 gap-0.5">
                  <AppText
                    className="text-3xs font-t3-bold uppercase tracking-wider"
                    style={{ color: tint }}
                    numberOfLines={1}
                  >
                    {copy.eyebrow}
                  </AppText>
                  <AppText className="text-sm font-t3-semibold text-foreground" numberOfLines={1}>
                    {copy.title}
                  </AppText>
                  <AppText className="text-xs text-foreground-muted" numberOfLines={1}>
                    {copy.story}
                  </AppText>
                </View>
                {canWear ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={COLLECTION.putOn(name ?? "")}
                    onPress={(event) => {
                      event.stopPropagation();
                      if (connection === null || threadId === null || wornId === undefined) return;
                      void wear(environmentId, connection, threadId, toggled(props.worn, wornId));
                      if (!reduced) moment(threadId, "dressed", clockSeconds());
                      setPutOnDone(true);
                    }}
                    className="rounded-full px-3 py-1.5 active:opacity-75"
                    style={{
                      backgroundColor: withAlpha(tint, 0.22),
                      borderWidth: 1,
                      borderColor: withAlpha(tint, 0.42),
                    }}
                  >
                    <AppText className="text-xs font-t3-semibold text-foreground">Wear</AppText>
                  </Pressable>
                ) : (
                  <View
                    className="rounded-full px-2.5 py-1"
                    style={{
                      backgroundColor: withAlpha(tint, 0.16),
                      borderWidth: 1,
                      borderColor: withAlpha(tint, 0.3),
                    }}
                  >
                    <AppText className="text-xs font-t3-semibold text-foreground">
                      {copy.chip}
                    </AppText>
                  </View>
                )}
              </Pressable>
            </GlassSurface>
          </Animated.View>
        </GestureDetector>
      </Animated.View>
    </View>
  );
}
