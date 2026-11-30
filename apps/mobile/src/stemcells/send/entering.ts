// A sent message's entrance when it flies (`motion/sendFlight.ts`): it stays hidden while its
// ghosts fly from the composer, starts their clock, and shows where they land, on Change.
import {
  type EntryAnimationsValues,
  type LayoutAnimation,
  withDelay,
  withTiming,
} from "react-native-reanimated";

import { flightLength, pictureDelay, SEND_FLIGHT, wayBetween } from "../line/kit";
import { takeLaunch } from "./launch";
import { FLIGHT_CLOCK, FLIGHT_FROM } from "./targets";

/** The entrance of a message that takes the newest send, or null when nothing was sent here. */
export function sentEntering(
  messageId: string,
): ((values: EntryAnimationsValues) => LayoutAnimation) | null {
  const launch = takeLaunch(messageId);
  if (launch === null) return null;
  const id = launch.id;
  const last = pictureDelay(Math.max(0, launch.pictures.length - 1));
  const clock = FLIGHT_CLOCK;
  const from = FLIGHT_FROM;
  return (values) => {
    "worklet";
    const row = {
      x: values.targetGlobalOriginX,
      y: values.targetGlobalOriginY,
      width: values.targetWidth,
      height: values.targetHeight,
    };
    const left = from.value.id === id ? (from.value.words ?? from.value.pictures[0] ?? null) : null;
    const length = flightLength(left === null ? 0 : wayBetween(left, row));
    const hold = length + last;
    clock.value = { id, start: 0, length, hold, row };
    return {
      initialValues: { opacity: 0 },
      animations: { opacity: withDelay(hold, withTiming(1, { duration: SEND_FLIGHT.cross })) },
    };
  };
}
