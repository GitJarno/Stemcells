// The opening on the phone (`stemcells/brand/opening.ts`): the launch screen's own picture first,
// "cells" sliding out from under "stem", then the app blooming out of the word's middle as the word
// flies into the header's wordmark on a ground of its own. Over the whole app, so nothing half-made
// shows; every motion runs on the UI thread, by frames shown.
import * as SplashScreen from "expo-splash-screen";
import { useCallback, useEffect, useRef } from "react";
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
  bloomAt,
  bloomOf,
  BLOOM_WORD_GONE,
  groundAt,
  LAUNCH_LOOKS,
  OPENING_BOX,
  OPENING_EDGE,
  OPENING_HEIGHT,
  OPENING_MOTION,
  OPENING_TUCK,
  WORD_GROUND,
  wordGroundAt,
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
const BLOOM_EASE = Easing.bezierFn(...OPENING_MOTION.bloomCurve);
const FADE_EASE = Easing.bezierFn(...OPENING_MOTION.fadeCurve);
/** The furthest one shown frame moves the word, in milliseconds: a 30 Hz frame. */
const LONGEST_STEP = 1000 / 30;
/** The bloom's disc never scales to nothing: a singular transform can drop the layer. */
const LEAST_SCALE = 0.001;

export function Opening() {
  const phase = useOpeningPhase();
  if (phase === "gone") return null;
  return <Word standing={phase === "standing"} />;
}

function Word(props: { readonly standing: boolean }) {
  const window = useWindowDimensions();
  const reduced = useReducedMotion();
  const gone = () => opening.end();
  const to = useSharedValue<Rect | null>(null);
  const middle = { x: window.width / 2, y: window.height / 2 };
  // The disc's size and soft edge depend on the window alone; where it flies, on the landing.
  const still = bloomOf(window, middle, middle);
  const shape = useSharedValue(still);
  const left = useRef({ revealed: false, capped: false, going: false });
  const { at: bloomed, start: bloom } = useShownFrames(OPENING_MOTION.bloom, BLOOM_EASE, gone);
  const { at: faded, start: fadeOut } = useShownFrames(OPENING_MOTION.fade, FADE_EASE, gone);

  // The word goes the moment "cells" is out and nothing holds it (or the cap has passed): the
  // decision is made outside React, so a busy render never delays it.
  const go = () => {
    const state = left.current;
    if (state.going || !state.revealed || !(opening.complete() || state.capped)) return;
    state.going = true;
    opening.mark(opening.complete() ? "complete" : "capped");
    void opening.target(window).then((rect) => {
      if (reduced) {
        opening.fade();
        fadeOut();
        return;
      }
      to.set(rect);
      // The bloom opens around the word all the way: its middle flies with the word's.
      const landing =
        rect === null ? middle : { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      shape.set(bloomOf(window, middle, landing));
      opening.fly();
      bloom();
    });
  };
  const revealed = () => {
    left.current.revealed = true;
    opening.mark("revealed");
    go();
  };
  const reveal = useShownFrames(OPENING_MOTION.reveal, REVEAL_EASE, revealed);
  const started = useRef(false);

  // The launch screen is the same picture, so it goes the moment this one is on screen.
  const shown = () => {
    if (started.current) return;
    started.current = true;
    opening.shown();
    SplashScreen.hide();
    if (reduced) revealed();
    else reveal.start();
  };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- follows the opening's holds, released outside React, and starts the cap: the word goes by then whatever the first screen still waits for
  useEffect(() => {
    const stop = opening.subscribe(go);
    const timer = setTimeout(() => {
      left.current.capped = true;
      go();
    }, OPENING_MOTION.cap);
    return () => {
      stop();
      clearTimeout(timer);
    };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- once, from the first frame: `go` reads the latest state through its ref
  }, []);

  const { radius } = still;
  const wordLeft = (window.width - WIDTH) / 2;
  const wordTop = (window.height - OPENING_HEIGHT) / 2;

  // The ground the disc hasn't opened thins away as the bloom goes, so the whole first screen comes
  // in the one gesture; under Reduce Motion it all fades.
  const ground = useAnimatedStyle(() => ({ opacity: (1 - faded.get()) * groundAt(bloomed.get()) }));
  const disc = useAnimatedStyle(() => {
    const at = bloomAt(shape.get(), bloomed.get());
    return {
      transform: [
        { translateX: at.x - middle.x },
        { translateY: at.y - middle.y },
        { scale: Math.max(at.scale, LEAST_SCALE) },
      ],
    };
  });
  const word = useAnimatedStyle(() => {
    const target = to.get();
    const p = bloomed.get();
    const scale = target === null ? 1 : 1 + (target.width / WIDTH - 1) * p;
    const x = target === null ? 0 : (target.x + target.width / 2 - middle.x) * p;
    const y = target === null ? 0 : (target.y + target.height / 2 - middle.y) * p;
    return {
      opacity: 1 - faded.get(),
      transform: [
        { translateX: ((1 - reveal.at.get()) * TUCK) / 2 + x },
        { translateY: y },
        { scale },
      ],
    };
  });
  // With no wordmark to land on, the word fades in place as the app opens out of it.
  const ink = useAnimatedStyle(() => ({
    opacity: to.get() === null ? Math.max(0, 1 - bloomed.get() / BLOOM_WORD_GONE) : 1,
  }));
  const own = useAnimatedStyle(() => ({
    opacity: wordGroundAt(bloomed.get(), to.get() !== null),
  }));
  const cells = useAnimatedStyle(() => ({
    transform: [{ translateX: -(1 - reveal.at.get()) * TUCK }],
  }));

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={props.standing ? "auto" : "none"}
      onLayout={() => requestAnimationFrame(shown)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[StyleSheet.absoluteFill, ground]}>
        <Animated.View
          style={[
            {
              position: "absolute",
              left: middle.x - radius,
              top: middle.y - radius,
              width: radius * 2,
              height: radius * 2,
              backgroundImage: `radial-gradient(circle closest-side, ${LOOK.ground}00 ${(still.clear * 100).toFixed(2)}%, ${LOOK.ground} 100%)`,
            },
            disc,
          ]}
        />
        {SIDES.map((side) => (
          <Sheet key={side} side={side} bloomed={bloomed} shape={shape} window={window} />
        ))}
      </Animated.View>
      <Animated.View
        style={[
          {
            position: "absolute",
            left: wordLeft,
            top: wordTop,
            width: WIDTH,
            height: OPENING_HEIGHT,
          },
          word,
        ]}
      >
        <Animated.View style={[styles.own, own]} />
        <Animated.View style={[styles.fill, ink]}>
          <Half path={WORDMARK_STEM} />
          <View style={[styles.under, { left: EDGE, width: WIDTH - EDGE }]}>
            <Animated.View style={[styles.fill, cells]}>
              <View style={[styles.fill, { left: -EDGE, width: WIDTH }]}>
                <Half path={WORDMARK_CELLS} />
              </View>
            </Animated.View>
          </View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const SIDES = ["top", "bottom", "left", "right"] as const;

/**
 * One sheet of ground, the window's size, standing just past one side of the bloom's disc: with
 * the other three it covers all the disc doesn't, and at the start they meet over the middle.
 */
function Sheet(props: {
  readonly side: (typeof SIDES)[number];
  readonly bloomed: SharedValue<number>;
  readonly shape: SharedValue<ReturnType<typeof bloomOf>>;
  readonly window: { readonly width: number; readonly height: number };
}) {
  const { side, bloomed, shape, window } = props;
  const style = useAnimatedStyle(() => {
    const { x, y, edge } = bloomAt(shape.get(), bloomed.get());
    if (side === "top") return { transform: [{ translateY: y - edge - window.height }] };
    if (side === "bottom") return { transform: [{ translateY: y + edge }] };
    if (side === "left") return { transform: [{ translateX: x - edge - window.width }] };
    return { transform: [{ translateX: x + edge }] };
  });
  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          left: 0,
          top: 0,
          width: window.width,
          height: window.height,
          backgroundColor: LOOK.ground,
        },
        style,
      ]}
    />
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
 * busy launch slows the reveal or the bloom instead of skipping it.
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

const styles = StyleSheet.create({
  under: { position: "absolute", top: 0, bottom: 0, overflow: "hidden" },
  fill: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0 },
  // The word's own ground: launch ground past its box, its edge soft, as wide as the word.
  own: {
    position: "absolute",
    left: -WORD_GROUND.pad,
    top: -WORD_GROUND.pad,
    width: WIDTH + WORD_GROUND.pad * 2,
    height: OPENING_HEIGHT + WORD_GROUND.pad * 2,
    borderRadius: OPENING_HEIGHT / 2 + WORD_GROUND.pad,
    backgroundColor: LOOK.ground,
    boxShadow: [{ offsetX: 0, offsetY: 0, blurRadius: WORD_GROUND.feather, color: LOOK.ground }],
  },
});
