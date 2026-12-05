// The opening on the phone (`stemcells/brand/opening.ts`): the launch screen's own picture first,
// "cells" sliding out from under "stem", then the word flying into the header's wordmark while the
// first screen, complete, fades in under it. Over the whole app, so nothing half-made shows.
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useRef, useState } from "react";
import { Appearance, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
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

const bezier = (curve: readonly [number, number, number, number]) => Easing.bezier(...curve);
const REVEAL = { duration: OPENING_MOTION.reveal, easing: bezier(OPENING_MOTION.revealCurve) };
const FLIGHT = { duration: OPENING_MOTION.flight, easing: bezier(OPENING_MOTION.flightCurve) };
const FADE = { duration: OPENING_MOTION.fade, easing: bezier(OPENING_MOTION.fadeCurve) };

export function Opening() {
  const phase = useOpeningPhase();
  if (phase === "gone") return null;
  return <Word phase={phase} />;
}

function Word(props: { readonly phase: "standing" | "flying" | "fading" }) {
  const window = useWindowDimensions();
  const reduced = useReducedMotion();
  const reveal = useSharedValue(0);
  const flight = useSharedValue(0);
  const fade = useSharedValue(0);
  const to = useSharedValue<Rect | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [capped, setCapped] = useState(false);
  const complete = useComplete();
  const started = useRef(false);

  // The launch screen is the same picture, so it goes the moment this one is on screen.
  const shown = () => {
    if (started.current) return;
    started.current = true;
    opening.mark("shown");
    SplashScreen.hide();
    const rested = () => setTimeout(() => setRevealed(true), OPENING_MOTION.rest);
    if (reduced) rested();
    else
      reveal.set(
        withTiming(1, REVEAL, (finished) => {
          if (finished) runOnJS(rested)();
        }),
      );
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
    const gone = () => opening.end();
    void opening.target(window).then((rect) => {
      if (cancelled) return;
      if (rect === null || reduced) {
        opening.fade();
        fade.set(withTiming(1, FADE, (finished) => finished && runOnJS(gone)()));
        return;
      }
      to.set(rect);
      opening.fly();
      flight.set(withTiming(1, FLIGHT, (finished) => finished && runOnJS(gone)()));
    });
    return () => {
      cancelled = true;
    };
  }, [props.phase, revealed, complete, capped, reduced, window, to, flight, fade]);

  const left = (window.width - WIDTH) / 2;
  const top = (window.height - OPENING_HEIGHT) / 2;
  const middle = { x: window.width / 2, y: window.height / 2 };

  const ground = useAnimatedStyle(() => ({
    opacity: (1 - flight.get()) * (1 - fade.get()),
  }));
  const word = useAnimatedStyle(() => {
    const target = to.get();
    const f = flight.get();
    const scale = target === null ? 1 : 1 + (target.width / WIDTH - 1) * f;
    const x = target === null ? 0 : (target.x + target.width / 2 - middle.x) * f;
    const y = target === null ? 0 : (target.y + target.height / 2 - middle.y) * f;
    return {
      opacity: 1 - fade.get(),
      transform: [
        { translateX: ((1 - reveal.get()) * TUCK) / 2 + x },
        { translateY: y },
        { scale },
      ],
    };
  });
  const cells = useAnimatedStyle(() => ({
    transform: [{ translateX: -(1 - reveal.get()) * TUCK }],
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
