// The opening on the phone (`stemcells/brand/opening.ts`): the launch screen's own picture first,
// "cells" sliding out from under "stem", then the word flying into the header's wordmark while the
// first screen, complete, fades in under it. Over the whole app, so nothing half-made shows.
import * as SplashScreen from "expo-splash-screen";
import { useCallback, useEffect, useRef, useState } from "react";
import { Appearance, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  runOnJS,
  type SharedValue,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

import { WORDMARK_VIEW_BOX } from "../../../../../stemcells/brand/mark.ts";
import {
  LAUNCH_LOOKS,
  OPENING_BOX,
  OPENING_EDGE,
  OPENING_HEIGHT,
  OPENING_MOTION,
  OPENING_TUCK,
  WORDMARK_CELLS,
  WORDMARK_STEM,
} from "../../../../../stemcells/brand/opening.ts";
import { opening, type Rect, useOpeningPhase } from "./state";

/** What the launch screen showed: the system's appearance as the app started, before any preference. */
const LOOK = LAUNCH_LOOKS[Appearance.getColorScheme() === "dark" ? "night" : "paper"];

const SCALE = OPENING_HEIGHT / OPENING_BOX.height;
const WIDTH = OPENING_BOX.width * SCALE;
/** Where "stem" ends and "cells" hides, from the word's left, in points. */
const EDGE = (OPENING_EDGE - OPENING_BOX.x) * SCALE;
const TUCK = OPENING_TUCK * SCALE;

const REVEAL_EASE = Easing.bezierFn(...OPENING_MOTION.revealCurve);
const FLIGHT_EASE = Easing.bezierFn(...OPENING_MOTION.flightCurve);
const FADE_EASE = Easing.bezierFn(...OPENING_MOTION.fadeCurve);
/** The furthest one shown frame moves the word, in milliseconds: a 30 Hz frame. */
const LONGEST_STEP = 1000 / 30;

export function Opening() {
  const phase = useOpeningPhase();
  if (phase === "gone") return null;
  return <Word phase={phase} />;
}

function Word(props: { readonly phase: "standing" | "flying" | "fading" }) {
  const window = useWindowDimensions();
  const reduced = useReducedMotion();
  const [revealed, setRevealed] = useState(false);
  const rested = () => setTimeout(() => setRevealed(true), OPENING_MOTION.rest);
  const gone = () => opening.end();
  const reveal = useShownFrames(OPENING_MOTION.reveal, REVEAL_EASE, rested);
  const { at: flown, start: fly } = useShownFrames(OPENING_MOTION.flight, FLIGHT_EASE, gone);
  const { at: faded, start: fadeOut } = useShownFrames(OPENING_MOTION.fade, FADE_EASE, gone);
  const to = useSharedValue<Rect | null>(null);
  const [capped, setCapped] = useState(false);
  const complete = useComplete();
  const started = useRef(false);

  // The launch screen is the same picture, so it goes the moment this one is on screen.
  const shown = () => {
    if (started.current) return;
    started.current = true;
    opening.mark("shown");
    SplashScreen.hide();
    if (reduced) rested();
    else reveal.start();
  };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the cap is wall time from the first frame: the word flies by then whatever the first screen still waits for
  useEffect(() => {
    const timer = setTimeout(() => setCapped(true), OPENING_MOTION.cap);
    return () => clearTimeout(timer);
  }, []);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- starts the native flight once the word has shown and the first screen is complete, measuring the header's wordmark then
  useEffect(() => {
    if (props.phase !== "standing" || !revealed || !(complete || capped)) return;
    opening.mark(complete ? "complete" : "capped");
    let cancelled = false;
    void opening.target(window).then((rect) => {
      if (cancelled) return;
      if (rect === null || reduced) {
        opening.fade();
        fadeOut();
        return;
      }
      to.set(rect);
      opening.fly();
      fly();
    });
    return () => {
      cancelled = true;
    };
  }, [props.phase, revealed, complete, capped, reduced, window, to, fly, fadeOut]);

  const left = (window.width - WIDTH) / 2;
  const top = (window.height - OPENING_HEIGHT) / 2;
  const middle = { x: window.width / 2, y: window.height / 2 };

  const ground = useAnimatedStyle(() => ({
    opacity: (1 - flown.get()) * (1 - faded.get()),
  }));
  const word = useAnimatedStyle(() => {
    const target = to.get();
    const f = flown.get();
    const scale = target === null ? 1 : 1 + (target.width / WIDTH - 1) * f;
    const x = target === null ? 0 : (target.x + target.width / 2 - middle.x) * f;
    const y = target === null ? 0 : (target.y + target.height / 2 - middle.y) * f;
    return {
      opacity: 1 - faded.get(),
      transform: [
        { translateX: ((1 - reveal.at.get()) * TUCK) / 2 + x },
        { translateY: y },
        { scale },
      ],
    };
  });
  const cells = useAnimatedStyle(() => ({
    transform: [{ translateX: -(1 - reveal.at.get()) * TUCK }],
  }));

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={props.phase === "standing" ? "auto" : "none"}
      onLayout={() => requestAnimationFrame(shown)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: LOOK.ground }, ground]} />
      <Animated.View
        style={[{ position: "absolute", left, top, width: WIDTH, height: OPENING_HEIGHT }, word]}
      >
        <Half path={WORDMARK_STEM} />
        <View style={[styles.under, { left: EDGE, width: WIDTH - EDGE }]}>
          <Animated.View style={[styles.fill, cells]}>
            <View style={[styles.fill, { left: -EDGE, width: WIDTH }]}>
              <Half path={WORDMARK_CELLS} />
            </View>
          </Animated.View>
        </View>
      </Animated.View>
    </View>
  );
}

/** One half of the word, on the whole word's box, so both halves keep the wordmark's spacing. */
function Half(props: { readonly path: string }) {
  return (
    <Svg
      width={WIDTH}
      height={OPENING_HEIGHT}
      viewBox={WORDMARK_VIEW_BOX}
      style={{ position: "absolute", left: 0, top: 0 }}
    >
      <Path d={props.path} fill={LOOK.ink} />
    </Svg>
  );
}

/**
 * A motion's eased progress, `duration` long in frames the screen shows: it runs while the app
 * mounts its first screen, and a frame that work holds back moves the word one step at most, so a
 * busy launch slows the reveal or the flight instead of skipping it.
 */
function useShownFrames(
  duration: number,
  ease: (progress: number) => number,
  done: () => void,
): { readonly at: SharedValue<number>; readonly start: () => void } {
  const at = useSharedValue(0);
  const run = useSharedValue(0);
  const frames = useFrameCallback((frame) => {
    "worklet";
    if (run.get() >= 1) return;
    const next = Math.min(
      1,
      run.get() + Math.min(frame.timeSincePreviousFrame ?? 0, LONGEST_STEP) / duration,
    );
    run.set(next);
    at.set(ease(next));
    if (next === 1) runOnJS(finish)();
  }, false);
  function finish() {
    frames.setActive(false);
    done();
  }
  const start = useCallback(() => frames.setActive(true), [frames]);
  return { at, start };
}

/** Whether nothing holds the word any longer: the first screen is complete. */
function useComplete(): boolean {
  const [complete, setComplete] = useState(opening.complete);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- follows the opening's holds, taken and released outside React
  useEffect(
    () =>
      opening.subscribe(() => {
        setComplete(opening.complete());
      }),
    [],
  );
  return complete;
}

const styles = StyleSheet.create({
  under: { position: "absolute", top: 0, bottom: 0, overflow: "hidden" },
  fill: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0 },
});
