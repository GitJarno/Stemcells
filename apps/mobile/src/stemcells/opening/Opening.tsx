// The opening on the phone (`stemcells/brand/opening.ts`): "stem" from the launch screen, "cells"
// budding letter by letter, then a centre pipe dive as the ground parts and the header wordmark
// rises in place (`Landing.tsx`). Every motion runs on the UI thread.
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
  curtainProgressAt,
  groundAt,
  LAUNCH_LOOKS,
  letterRevealAt,
  OPENING_BOX,
  OPENING_EXIT_MS,
  OPENING_HEIGHT,
  OPENING_MOTION,
  OPENING_TUCK,
  pipeDiveAt,
  WORDMARK_CELLS_LETTERS,
  WORDMARK_STEM,
  type WordmarkLetter,
} from "../../../../../stemcells/brand/opening.ts";
import { opening, useOpeningPhase } from "./state";

/** What the launch screen showed: the system's appearance as the app started, before any preference. */
const LOOK = LAUNCH_LOOKS[Appearance.getColorScheme() === "dark" ? "night" : "paper"];

const SCALE = OPENING_HEIGHT / OPENING_BOX.height;
const WIDTH = OPENING_BOX.width * SCALE;
const TUCK = OPENING_TUCK * SCALE;

const REVEAL_EASE = Easing.bezierFn(...OPENING_MOTION.revealCurve);
const FADE_EASE = Easing.bezierFn(...OPENING_MOTION.fadeCurve);
/** The furthest one shown frame advances, in milliseconds, so a mount spike slows rather than skips. */
const LONGEST_STEP = 1000 / 24;
/** The curtain disc never scales to nothing: a singular transform can drop the layer. */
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
  const middle = { x: window.width / 2, y: window.height / 2 };
  const still = bloomOf(window, middle, middle);
  const shape = useSharedValue(still);
  const left = useRef({ revealed: false, capped: false, going: false });
  const exitMs = useSharedValue(0);
  const exiting = useSharedValue(0);
  const exitRun = useFrameClock(OPENING_EXIT_MS, exitMs, gone);
  const { at: faded, start: fadeOut } = useShownFrames(OPENING_MOTION.fade, FADE_EASE, gone);

  // The word goes synchronously the moment "cells" is out and nothing holds it (or the cap passes):
  // no layout measurement roundtrip, no React commit in the way.
  const go = () => {
    const state = left.current;
    if (state.going || !state.revealed || !(opening.complete() || state.capped)) return;
    state.going = true;
    opening.mark(opening.complete() ? "complete" : "capped");
    if (reduced) {
      opening.fade();
      fadeOut();
      return;
    }
    exiting.set(1);
    opening.fly();
    exitRun.start();
  };
  const revealed = () => {
    left.current.revealed = true;
    opening.mark("revealed");
    go();
  };
  const revealRaw = useSharedValue(0);
  const revealEased = useSharedValue(0);
  const reveal = useRevealFrames(OPENING_MOTION.reveal, revealRaw, revealEased, revealed);
  const started = useRef(false);

  // The launch screen is the same picture, so it goes the moment this one is on screen.
  const shown = () => {
    if (started.current) return;
    started.current = true;
    opening.shown();
    SplashScreen.hide();
    if (reduced) {
      revealRaw.set(1);
      revealEased.set(1);
      revealed();
    } else {
      reveal.start();
    }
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

  const ground = useAnimatedStyle(() => {
    const curtain = exiting.get() === 0 ? 0 : curtainProgressAt(exitMs.get());
    return { opacity: (1 - faded.get()) * groundAt(curtain) };
  });
  const disc = useAnimatedStyle(() => {
    const curtain = exiting.get() === 0 ? 0 : curtainProgressAt(exitMs.get());
    const at = bloomAt(shape.get(), curtain);
    return {
      transform: [
        { scaleX: Math.max(at.scaleX, LEAST_SCALE) },
        { scaleY: Math.max(at.scaleY, LEAST_SCALE) },
      ],
    };
  });
  const word = useAnimatedStyle(() => {
    const tuck = ((1 - revealEased.get()) * TUCK) / 2;
    const pose =
      exiting.get() === 0 ? { scale: 1, translateY: 0, opacity: 1 } : pipeDiveAt(exitMs.get());
    return {
      opacity: (1 - faded.get()) * pose.opacity,
      transform: [{ translateX: tuck }, { translateY: pose.translateY }, { scale: pose.scale }],
    };
  });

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
          <Sheet
            key={side}
            side={side}
            exitMs={exitMs}
            exiting={exiting}
            shape={shape}
            window={window}
          />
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
        <Glyph path={WORDMARK_STEM} />
        {WORDMARK_CELLS_LETTERS.map((letter, index) => (
          <CellLetter key={letter.left} letter={letter} index={index} progress={revealRaw} />
        ))}
      </Animated.View>
    </View>
  );
}

/** One letter of "cells", budding smoothly in reading order around its optical centre. */
function CellLetter(props: {
  readonly letter: WordmarkLetter;
  readonly index: number;
  readonly progress: SharedValue<number>;
}) {
  const { letter, index, progress } = props;
  const ox = (letter.centerX - OPENING_BOX.x) * SCALE - WIDTH / 2;
  const oy = (letter.centerY - OPENING_BOX.y) * SCALE - OPENING_HEIGHT / 2;
  const style = useAnimatedStyle(() => {
    const pose = letterRevealAt(index, progress.get());
    return {
      opacity: pose.opacity,
      transform: [
        { translateX: pose.translateX + ox },
        { translateY: pose.translateY + oy },
        { scale: pose.scale },
        { translateX: -ox },
        { translateY: -oy },
      ],
    };
  });
  return (
    <Animated.View style={[styles.fill, style]}>
      <Glyph path={letter.path} />
    </Animated.View>
  );
}

const SIDES = ["top", "bottom", "left", "right"] as const;

/**
 * One sheet of ground, the window's size, standing just past one side of the curtain's disc: with
 * the other three it covers all the disc doesn't, and at the start they meet over the middle.
 */
function Sheet(props: {
  readonly side: (typeof SIDES)[number];
  readonly exitMs: SharedValue<number>;
  readonly exiting: SharedValue<number>;
  readonly shape: SharedValue<ReturnType<typeof bloomOf>>;
  readonly window: { readonly width: number; readonly height: number };
}) {
  const { side, exitMs, exiting, shape, window } = props;
  const style = useAnimatedStyle(() => {
    const curtain = exiting.get() === 0 ? 0 : curtainProgressAt(exitMs.get());
    const { x, y, edgeX, edgeY } = bloomAt(shape.get(), curtain);
    if (side === "top") return { transform: [{ translateY: y - edgeY - window.height }] };
    if (side === "bottom") return { transform: [{ translateY: y + edgeY }] };
    if (side === "left") return { transform: [{ translateX: x - edgeX - window.width }] };
    return { transform: [{ translateX: x + edgeX }] };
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

/** One outline on the whole word's box, so every glyph keeps the wordmark's exact kerning. */
function Glyph(props: { readonly path: string }) {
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

/** Advances both linear (`raw`) and eased (`eased`) reveal progress on the UI thread. */
function useRevealFrames(
  duration: number,
  raw: SharedValue<number>,
  eased: SharedValue<number>,
  done: () => void,
): { readonly start: () => void } {
  const running = useRef<{ readonly setActive: (active: boolean) => void } | null>(null);
  function finish() {
    running.current?.setActive(false);
    running.current = null;
    done();
  }
  const frames = useFrameCallback((frame) => {
    "worklet";
    if (raw.get() >= 1) return;
    const next = Math.min(
      1,
      raw.get() + Math.min(frame.timeSincePreviousFrame ?? 0, LONGEST_STEP) / duration,
    );
    raw.set(next);
    eased.set(REVEAL_EASE(next));
    if (next === 1) runOnJS(finish)();
  }, false);
  const start = useCallback(() => {
    running.current = frames;
    frames.setActive(true);
  }, [frames]);
  return { start };
}

/** Advances an elapsed millisecond clock up to `duration` on the UI thread. */
function useFrameClock(
  duration: number,
  elapsed: SharedValue<number>,
  done: () => void,
): { readonly start: () => void } {
  const running = useRef<{ readonly setActive: (active: boolean) => void } | null>(null);
  function finish() {
    running.current?.setActive(false);
    running.current = null;
    done();
  }
  const frames = useFrameCallback((frame) => {
    "worklet";
    if (elapsed.get() >= duration) return;
    const next = Math.min(
      duration,
      elapsed.get() + Math.min(frame.timeSincePreviousFrame ?? 0, LONGEST_STEP),
    );
    elapsed.set(next);
    if (next === duration) runOnJS(finish)();
  }, false);
  const start = useCallback(() => {
    running.current = frames;
    frames.setActive(true);
  }, [frames]);
  return { start };
}

/** Eased progress for the Reduce Motion fade on the UI thread. */
function useShownFrames(
  duration: number,
  ease: (progress: number) => number,
  done: () => void,
): { readonly at: SharedValue<number>; readonly start: () => void } {
  const at = useSharedValue(0);
  const run = useSharedValue(0);
  const running = useRef<{ readonly setActive: (active: boolean) => void } | null>(null);
  function finish() {
    running.current?.setActive(false);
    running.current = null;
    done();
  }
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
  const start = useCallback(() => {
    running.current = frames;
    frames.setActive(true);
  }, [frames]);
  return { at, start };
}

const styles = StyleSheet.create({
  fill: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0 },
});
