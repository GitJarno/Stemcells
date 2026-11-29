// Effort as a tuner, as the Mac draws it (`apps/web/…/EffortTuner.tsx`): a thin rail with a notch
// per level, filled cool to hot up to the chosen one under a round thumb, each level's word beneath
// its notch. A tap or a drag snaps to a notch, a tick at each one crossed; VoiceOver adjusts it.
import * as Haptics from "expo-haptics";
import { useEffectEvent, useRef, useState } from "react";
import { View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { AppText } from "../upstream/modelPick";
import { EFFORT_RAMP, effortPosition, effortTone } from "./kit";

export interface TunerLevel {
  readonly id: string;
  readonly label: string;
}

/** The thumb's width: the notches sit half of it in from each end, so it never leaves the box. */
const THUMB = 22;
const RAIL = 4;
const NOTCH = 6;
/** The rail's row, tall enough to take a finger. */
const ROW = 32;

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
  const [width, setWidth] = useState(0);
  const [dragged, setDragged] = useState<number | null>(null);
  // The notch under the finger as the gesture reports it, ahead of the render that shows it.
  const dragRef = useRef<number | null>(null);
  const reduceMotion = useReducedMotion();
  const shown = dragged ?? chosen;
  const span = Math.max(0, width - THUMB);
  const step = count > 1 ? span / (count - 1) : 0;
  const tones = levels.map((_, index) => effortTone(effortPosition(index, count)));
  const notches = levels.map((_, index) => index);

  const position = useDerivedValue(() =>
    withTiming(Math.max(shown, 0), { duration: reduceMotion ? 0 : 140 }),
  );
  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: position.value * step }],
    borderColor: count > 1 ? interpolateColor(position.value, notches, tones) : tones[0],
  }));
  const fillStyle = useAnimatedStyle(() => ({ width: position.value * step }));

  const nearest = (x: number) =>
    step > 0 ? Math.min(count - 1, Math.max(0, Math.round((x - THUMB / 2) / step))) : 0;
  const drag = (index: number | null) => {
    dragRef.current = index;
    setDragged(index);
  };
  const commit = (index: number) => {
    const level = levels[Math.min(count - 1, Math.max(0, index))];
    if (level && level.id !== props.value) props.onChange(level.id);
  };
  const begin = useEffectEvent((x: number) => {
    if (locked) return;
    const index = nearest(x);
    if (index !== shown) void Haptics.selectionAsync();
    drag(index);
  });
  const slide = useEffectEvent((x: number) => {
    if (dragRef.current === null) return;
    const index = nearest(x);
    if (index === dragRef.current) return;
    void Haptics.selectionAsync();
    drag(index);
  });
  const end = useEffectEvent(() => {
    const at = dragRef.current;
    if (at === null) return;
    drag(null);
    commit(at);
  });
  const cancel = useEffectEvent(() => drag(null));
  const tapped = useEffectEvent((x: number) => {
    if (locked) return;
    const index = nearest(x);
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
  // Built once: the worklets plugin copies what a gesture's callbacks close over when it's built.
  // Sideways sets the level; up and down still move the sheet.
  const [gesture] = useState(() =>
    Gesture.Race(
      Gesture.Pan()
        .runOnJS(true)
        .activeOffsetX([-4, 4])
        .failOffsetY([-14, 14])
        .onStart((event) => begin(event.x))
        .onUpdate((event) => slide(event.x))
        .onEnd(() => end())
        .onFinalize(() => cancel()),
      Gesture.Tap()
        .runOnJS(true)
        .onEnd((event, success) => {
          if (success) tapped(event.x);
        }),
    ),
  );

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
        style={{ opacity: locked ? 0.5 : 1 }}
      >
        <View style={{ height: ROW, marginHorizontal: THUMB / 2 }}>
          <View
            className="rounded-full bg-foreground/12"
            style={{ marginTop: (ROW - RAIL) / 2, height: RAIL }}
          />
          {shown >= 0 && span > 0 ? (
            <Animated.View
              className="absolute rounded-full"
              style={[
                { left: 0, top: (ROW - RAIL) / 2, height: RAIL, overflow: "hidden" },
                fillStyle,
              ]}
            >
              <Svg width={span} height={RAIL}>
                <Defs>
                  <LinearGradient id="effort-ramp" x1="0" y1="0" x2="1" y2="0">
                    {EFFORT_RAMP.map((stop, index) => (
                      <Stop key={stop} offset={index / (EFFORT_RAMP.length - 1)} stopColor={stop} />
                    ))}
                  </LinearGradient>
                </Defs>
                <Rect width={span} height={RAIL} fill="url(#effort-ramp)" />
              </Svg>
            </Animated.View>
          ) : null}
          {levels.map((level, index) => (
            <View
              key={level.id}
              className={index <= shown ? "bg-white/80" : "bg-foreground/30"}
              style={{
                position: "absolute",
                left: index * step - NOTCH / 2,
                top: (ROW - NOTCH) / 2,
                width: NOTCH,
                height: NOTCH,
                borderRadius: NOTCH / 2,
              }}
            />
          ))}
          {shown >= 0 && span > 0 ? (
            <Animated.View
              className="absolute bg-white"
              style={[
                {
                  left: -THUMB / 2,
                  top: (ROW - THUMB) / 2,
                  width: THUMB,
                  height: THUMB,
                  borderRadius: THUMB / 2,
                  borderWidth: 2.5,
                  shadowColor: "#000",
                  shadowOpacity: 0.18,
                  shadowRadius: 2,
                  shadowOffset: { width: 0, height: 1 },
                  elevation: 2,
                },
                thumbStyle,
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
  const slot = Math.max(step, THUMB);
  if (index === 0) return { position: "absolute", left: 0, textAlign: "left" } as const;
  if (index === count - 1) return { position: "absolute", right: 0, textAlign: "right" } as const;
  return {
    position: "absolute",
    left: THUMB / 2 + index * step - slot / 2,
    width: slot,
    textAlign: "center",
  } as const;
}
