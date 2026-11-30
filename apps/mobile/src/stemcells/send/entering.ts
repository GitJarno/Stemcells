// A sent message's entrance when it flies (`motion/sendFlight.ts`): it stays hidden while its
// ghosts fly from the composer, and shows under them as they land, on Change. The flight decides
// when (`SendFlightLayer.tsx`), so the message waits for ghosts that wait for its place.
import {
  type AnimationObject,
  defineAnimation,
  type EntryAnimationsValues,
  type LayoutAnimation,
} from "react-native-reanimated";

import { SEND_FLIGHT } from "../line/kit";
import { type SentMessage, takeLaunch } from "./launch";
import { FLIGHT_CLOCK } from "./targets";

/** A flight that stops drawing (its chat gone) never keeps its message hidden longer than this. */
const LONGEST = 4000;

/** The message's opacity, from the flight's landing: 0 until the ghosts are there, then Change. */
function landing(key: string): number {
  "worklet";
  const clock = FLIGHT_CLOCK;
  // Typed as the value it animates, as Reanimated types its own (`withTiming`).
  return defineAnimation<AnimationObject<number>>(1, () => {
    "worklet";
    return {
      current: 0,
      onStart: (animation: AnimationObject<number> & { began: number }, _value, now) => {
        animation.began = now;
        animation.current = 0;
      },
      onFrame: (animation: AnimationObject<number> & { began: number }, now) => {
        const flying = clock.value[key];
        const shown =
          flying === undefined || now - animation.began > LONGEST
            ? 1
            : flying.landedAt === 0
              ? 0
              : Math.min(1, (now - flying.landedAt) / SEND_FLIGHT.cross);
        animation.current = shown;
        return shown >= 1;
      },
    };
  }) as unknown as number;
}

/** The entrance of a message that takes a send from here, or null when nothing was sent here. */
export function sentEntering(
  message: SentMessage,
): ((values: EntryAnimationsValues) => LayoutAnimation) | null {
  const launch = takeLaunch(message);
  if (launch === null) return null;
  const key = String(launch.id);
  const clock = FLIGHT_CLOCK;
  return () => {
    "worklet";
    // Drawn again mid-flight (the list remounting it), it keeps to the same landing.
    if (clock.value[key] === undefined) {
      clock.value = {
        ...clock.value,
        [key]: { flight: null, start: 0, wordsThen: null, picturesThen: [], landedAt: 0 },
      };
    }
    return { initialValues: { opacity: 0 }, animations: { opacity: landing(key) } };
  };
}
