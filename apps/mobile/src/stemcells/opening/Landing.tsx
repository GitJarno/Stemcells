// The header's wordmark as the opening's landing: hidden while the opening's word stands at the
// middle, then rising out of its own pipe in place once the center wordmark dives (`opening.ts`).
// Under Reduce Motion or when mounted after the opening has gone, it stands at rest immediately.
import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
} from "react-native-reanimated";

import { OPENING_MOTION, pipeRiseAt } from "../../../../../stemcells/brand/opening.ts";
import { opening, useOpeningPhase } from "./state";

const TOTAL_RISE_MS = OPENING_MOTION.riseDelay + OPENING_MOTION.rise;
const LONGEST_STEP = 1000 / 24;

export function OpeningLanding(props: { readonly children: ReactNode }) {
  const phase = useOpeningPhase();
  const reduced = useReducedMotion();
  // Mode: 0 = hidden (standing), 1 = piping up (flying), 2 = at rest (done / reduced / mounted late).
  const mode = useSharedValue(phase === "standing" ? 0 : 2);
  const elapsed = useSharedValue(0);
  const started = useRef(phase !== "standing");
  const running = useRef<{ readonly setActive: (active: boolean) => void } | null>(null);

  function finish() {
    running.current?.setActive(false);
    running.current = null;
  }

  const frames = useFrameCallback((frame) => {
    "worklet";
    if (mode.get() !== 1) return;
    const next = Math.min(
      TOTAL_RISE_MS,
      elapsed.get() + Math.min(frame.timeSincePreviousFrame ?? 0, LONGEST_STEP),
    );
    elapsed.set(next);
    if (next >= TOTAL_RISE_MS) {
      mode.set(2);
      runOnJS(finish)();
    }
  }, false);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- tells the opening, outside React, that the header's wordmark is mounted
  useLayoutEffect(() => opening.land({}), []);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- stops the UI-thread frame callback if the header unmounts mid-rise
  useEffect(
    () => () => {
      frames.setActive(false);
    },
    [frames],
  );

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- starts the UI-thread pipe rise the moment the opening begins diving
  useEffect(() => {
    if (started.current) return;
    if (phase === "standing") return;
    started.current = true;
    if (phase === "fading" || phase === "gone" || reduced) {
      mode.set(2);
      return;
    }
    elapsed.set(0);
    mode.set(1);
    running.current = frames;
    frames.setActive(true);
  }, [phase, reduced, frames, mode, elapsed]);

  const style = useAnimatedStyle(() => {
    const state = mode.get();
    if (state === 0) {
      return { opacity: 0, transform: [{ translateY: 7 }, { scale: 0.48 }] };
    }
    if (state === 2) {
      return { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] };
    }
    const pose = pipeRiseAt(elapsed.get() - OPENING_MOTION.riseDelay);
    return {
      opacity: pose.opacity,
      transform: [{ translateY: pose.translateY }, { scale: pose.scale }],
    };
  });

  return (
    <Animated.View collapsable={false} style={style}>
      {props.children}
    </Animated.View>
  );
}
