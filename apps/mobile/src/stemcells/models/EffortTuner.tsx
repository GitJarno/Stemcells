// Effort as a tuner, as the Mac draws it (`apps/web/…/EffortTuner.tsx`): a track as thick as the
// segmented controls beside it, filled cool to hot up to a ball the finger presses and drags, a
// tick at each level it crosses; let go and it settles on the nearest. VoiceOver adjusts it.
import * as Haptics from "expo-haptics";
import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { Platform, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { AppText, segmentedControlColors, useControlTheme } from "../upstream/modelPick";
import { EFFORT_RAMP } from "./kit";

export interface TunerLevel {
  readonly id: string;
  readonly label: string;
}

/** T3's segmented control's height and inset, so the tuner reads as one of the tracks. */
const HEIGHT = 36;
const INSET = 3;
const BALL = HEIGHT - INSET * 2;
const DOT = 4;
/** A press this close to the ball takes hold of it where it is; farther, the ball comes to it. */
const REACH = BALL / 2 + 10;
const SETTLE = { damping: 22, stiffness: 320, mass: 0.7 } as const;

export function EffortTuner(props: {
  readonly label: string;
  readonly levels: readonly TunerLevel[];
  /** The chosen level's id; null when none is lit. */
  readonly value: string | null;
  readonly locked?: boolean;
  /** A level picked; the tuner has already ticked for it. */
  readonly onChange: (id: string) => void;
}) {
  const { levels } = props;
  const count = levels.length;
  const chosen = levels.findIndex((level) => level.id === props.value);
  const locked = props.locked === true;
  const { colors, colorScheme, themeId } = useControlTheme();
  const { trackColor, selectedColor } = segmentedControlColors(
    colors,
    colorScheme,
    undefined,
    Platform.OS,
    themeId,
  );
  const [width, setWidth] = useState(0);
  // The level under the finger while it holds the ball, ahead of the pick it becomes.
  const [held, setHeld] = useState<number | null>(null);
  const shown = held ?? chosen;
  const span = Math.max(0, width - INSET * 2 - BALL);
  const step = count > 1 ? span / (count - 1) : 0;

  /** What the worklets read: the drawing's measure and the pick, as the last render left them. */
  const geometry = useSharedValue({ step, last: count - 1, chosen, locked });
  const at = useSharedValue(Math.max(chosen, 0) * step);
  const hold = useSharedValue(-1);
  const grab = useSharedValue(0);
  const pressed = useSharedValue(0);
  const laidOutStep = useRef(step);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- hands the UI thread's gesture the new measure and pick; a new pick glides the ball there, a new measure moves it at once
  useLayoutEffect(() => {
    geometry.set({ step, last: count - 1, chosen, locked });
    const measured = laidOutStep.current !== step;
    laidOutStep.current = step;
    if (hold.value >= 0) return;
    const target = Math.max(chosen, 0) * step;
    at.set(measured ? target : withSpring(target, SETTLE));
  }, [at, chosen, count, geometry, hold, locked, step]);

  const commit = (index: number) => {
    const level = levels[Math.min(count - 1, Math.max(0, index))];
    if (level && level.id !== props.value) props.onChange(level.id);
  };
  const crossed = useEffectEvent((index: number) => {
    void Haptics.selectionAsync();
    setHeld(index);
  });
  const settled = useEffectEvent((index: number) => {
    setHeld(null);
    if (index !== chosen) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
      commit(index);
    }
  });
  const tapped = useEffectEvent((index: number) => {
    if (index === chosen) return;
    void Haptics.selectionAsync();
    commit(index);
  });
  const stepBy = (by: number) => {
    if (locked) return;
    const index = Math.min(count - 1, Math.max(0, chosen < 0 ? 0 : chosen + by));
    if (index === chosen) return;
    void Haptics.selectionAsync();
    commit(index);
  };

  // Built once, on the UI thread: it reads the drawing through `geometry`, never a render's closure.
  // Sideways moves the ball; up and down still move the sheet.
  const [gesture] = useState(() => {
    const follow = (x: number) => {
      "worklet";
      const { step: gap, last } = geometry.value;
      const along = Math.min(gap * last, Math.max(0, x - grab.value - INSET - BALL / 2));
      at.set(along);
      const index = Math.round(along / gap);
      if (index !== hold.value) {
        hold.set(index);
        runOnJS(crossed)(index);
      }
    };
    const pan = Gesture.Pan()
      .activeOffsetX([-4, 4])
      .failOffsetY([-14, 14])
      .onBegin(() => {
        if (geometry.value.locked) return;
        pressed.set(withTiming(1, { duration: 110 }));
      })
      .onStart((event) => {
        const { step: gap, chosen: lit, locked: still } = geometry.value;
        if (still || gap <= 0) return;
        const centre = INSET + BALL / 2 + at.value;
        grab.set(lit >= 0 && Math.abs(event.x - centre) <= REACH ? event.x - centre : 0);
        hold.set(lit);
        follow(event.x);
      })
      .onUpdate((event) => {
        if (hold.value >= 0) follow(event.x);
      })
      .onEnd((_event, success) => {
        const index = hold.value;
        if (!success || index < 0) return;
        at.set(withSpring(index * geometry.value.step, SETTLE));
        hold.set(-1);
        runOnJS(settled)(index);
      })
      .onFinalize(() => {
        pressed.set(withTiming(0, { duration: 160 }));
        if (hold.value < 0) return;
        // Taken by the sheet or cancelled: back where it stood.
        const { step: gap, chosen: lit } = geometry.value;
        at.set(withSpring(Math.max(lit, 0) * gap, SETTLE));
        hold.set(-1);
        runOnJS(settled)(lit);
      });
    const tap = Gesture.Tap().onEnd((event, success) => {
      const { step: gap, last, locked: still } = geometry.value;
      if (!success || still || gap <= 0) return;
      const index = Math.min(last, Math.max(0, Math.round((event.x - INSET - BALL / 2) / gap)));
      at.set(withSpring(index * gap, SETTLE));
      runOnJS(tapped)(index);
    });
    return Gesture.Race(pan, tap);
  });

  const ballStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: at.value }, { scale: 1 + pressed.value * 0.1 }],
  }));
  const fillStyle = useAnimatedStyle(() => ({ width: at.value + BALL }));
  const lit = shown >= 0 && span > 0;

  return (
    <GestureDetector gesture={gesture}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={props.label}
        {...(chosen >= 0 ? { accessibilityValue: { text: levels[chosen]!.label } } : {})}
        accessibilityState={{ disabled: locked }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(event) =>
          stepBy(event.nativeEvent.actionName === "increment" ? 1 : -1)
        }
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={{ gap: 6, opacity: locked ? 0.5 : 1 }}
      >
        <View
          className="rounded-full"
          style={{ height: HEIGHT, backgroundColor: trackColor, overflow: "hidden" }}
        >
          {lit ? (
            <Animated.View
              style={[
                {
                  position: "absolute",
                  left: INSET,
                  top: INSET,
                  height: BALL,
                  borderRadius: BALL / 2,
                  overflow: "hidden",
                },
                fillStyle,
              ]}
            >
              <Svg width={span + BALL} height={BALL}>
                <Defs>
                  <LinearGradient id="effort-ramp" x1="0" y1="0" x2="1" y2="0">
                    {EFFORT_RAMP.map((stop, index) => (
                      <Stop key={stop} offset={index / (EFFORT_RAMP.length - 1)} stopColor={stop} />
                    ))}
                  </LinearGradient>
                </Defs>
                <Rect width={span + BALL} height={BALL} fill="url(#effort-ramp)" />
              </Svg>
            </Animated.View>
          ) : null}
          {span > 0
            ? levels.map((level, index) => (
                <View
                  key={level.id}
                  className={index < shown ? "bg-white/75" : "bg-foreground/25"}
                  style={{
                    position: "absolute",
                    left: INSET + BALL / 2 + index * step - DOT / 2,
                    top: (HEIGHT - DOT) / 2,
                    width: DOT,
                    height: DOT,
                    borderRadius: DOT / 2,
                  }}
                />
              ))
            : null}
          {lit ? (
            <Animated.View
              style={[
                {
                  position: "absolute",
                  left: INSET,
                  top: INSET,
                  width: BALL,
                  height: BALL,
                  borderRadius: BALL / 2,
                  backgroundColor: selectedColor,
                  shadowColor: "#000",
                  shadowOpacity: 0.16,
                  shadowRadius: 3,
                  shadowOffset: { width: 0, height: 1 },
                  elevation: 2,
                },
                ballStyle,
              ]}
            />
          ) : null}
        </View>
        <View style={{ height: 18 }}>
          {levels.map((level, index) => (
            <AppText
              key={level.id}
              textRole="label"
              numberOfLines={1}
              className={
                index === shown
                  ? "font-t3-medium text-foreground"
                  : index < shown
                    ? "text-foreground-secondary"
                    : "text-foreground-muted"
              }
              style={labelPlace(index, count, step)}
            >
              {level.label}
            </AppText>
          ))}
        </View>
      </View>
    </GestureDetector>
  );
}

/** Under its notch, as wide as the space between two; the ends' words stand flush with the edges. */
function labelPlace(index: number, count: number, step: number) {
  const slot = Math.max(step, BALL);
  if (index === 0) return { position: "absolute", left: 0, textAlign: "left" } as const;
  if (index === count - 1) return { position: "absolute", right: 0, textAlign: "right" } as const;
  return {
    position: "absolute",
    left: INSET + BALL / 2 + index * step - slot / 2,
    width: slot,
    textAlign: "center",
  } as const;
}
