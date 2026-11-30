// The send's ghosts over a chat (`motion/sendFlight.ts`): once the new message takes the launch,
// the typed words rise from the composer and give way to the message's own, the bubble fills in
// round them, and each picture flies from its tile in the tray to its tile in the message. Where
// they land is measured every frame, so a scrolling feed carries the landing with it.
import { Image } from "expo-image";
import { useSyncExternalStore } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  measure,
  runOnJS,
  type SharedValue,
  useAnimatedRef,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
} from "react-native-reanimated";
import { useResolveClassNames } from "uniwind";

import {
  type FlightBox,
  flightAt,
  LIST_MOTION,
  pictureDelay,
  SEND_FLIGHT,
  within,
} from "../line/kit";
import { useComposerDraft } from "../upstream/sendFlight";
import { endLaunch, type Launch, launchNow, subscribeLaunch } from "./launch";
import { editorProbe, hideField } from "./probes";
import { FLIGHT_CLOCK, FLIGHT_FROM, useTargets } from "./targets";

/** The bubble's room round its words, and its corners (`ThreadFeed.tsx`'s user bubble). */
const PAD = { x: 14, y: 10 };
const RADIUS = 20;
const TILE_RADIUS = 14;

interface Frame {
  readonly shown: number;
  readonly typed: FlightBox;
  readonly typedShown: number;
  readonly sent: FlightBox;
  readonly sentShown: number;
  readonly fill: FlightBox;
  readonly fillShown: number;
  readonly pictures: ReadonlyArray<FlightBox>;
  readonly origin: { readonly x: number; readonly y: number };
}

export function SendFlightLayer(props: { readonly threadKey: string }) {
  const launch = useSyncExternalStore(subscribeLaunch, launchNow);
  if (launch === null || launch.threadKey !== props.threadKey) return null;
  return <Flight key={launch.id} launch={launch} />;
}

const NOWHERE = { x: 0, y: 0, width: 0, height: 0 };

function Flight(props: { readonly launch: Launch }) {
  const { launch } = props;
  const root = useAnimatedRef<View>();
  const targets = useTargets(launch.id);
  const fillColor = useResolveClassNames("bg-user-bubble").backgroundColor;
  const sentColor = useResolveClassNames("text-user-bubble-foreground").color;
  const typedColor = useResolveClassNames("text-foreground").color;
  const frame = useSharedValue<Frame>({
    shown: 0,
    typed: NOWHERE,
    typedShown: 1,
    sent: NOWHERE,
    sentShown: 0,
    fill: NOWHERE,
    fillShown: 0,
    pictures: launch.pictures.map(() => NOWHERE),
    origin: { x: 0, y: 0 },
  });
  // The composer clears a moment after Send: from then the ghosts stand in for what it held.
  const draft = useComposerDraft(launch.draftKey);
  const cleared = draft.text.trim() === "" && draft.attachments.length === 0;
  const clearedAt = useSharedValue(0);
  const id = launch.id;
  const words = targets.words;
  const tiles = targets.pictures;
  const editor = editorProbe(launch.draftKey);
  const { draftKey } = launch;
  const hide = (hidden: boolean) => hideField(draftKey, hidden);
  const done = () => {
    hideField(draftKey, false);
    endLaunch(id);
  };
  const fieldHidden = useSharedValue(false);

  useFrameCallback((info) => {
    "worklet";
    const here = measure(root);
    const left = FLIGHT_FROM.value;
    if (here === null || left.id !== id) return;
    const origin = { x: here.pageX, y: here.pageY };
    // The words and the tray leave from the field wherever it stands now: with the keyboard
    // going, the composer carries them down before they rise. Its foot is what the keyboard
    // moves; its top also falls as a long draft clears.
    const field = editor === null ? null : measure(editor);
    const dx = field === null || left.field === null ? 0 : field.pageX - left.field.x;
    const dy =
      field === null || left.field === null
        ? 0
        : field.pageY + field.height - (left.field.y + left.field.height);
    const carried = (box: FlightBox) => ({ ...box, x: box.x + dx, y: box.y + dy });
    const from = left.words === null ? null : carried(left.words);
    const starts = left.pictures.map(carried);
    const clock = FLIGHT_CLOCK.value;
    if (clock.id !== id) {
      if (!cleared) {
        if (info.timeSinceFirstFrame > SEND_FLIGHT.longest) runOnJS(done)();
        return;
      }
      if (clearedAt.value === 0) clearedAt.value = info.timestamp;
      if (from !== null && !fieldHidden.value) {
        fieldHidden.value = true;
        runOnJS(hide)(true);
      }
      const waited = info.timestamp - clearedAt.value;
      // No message took this send in time: it went to a queue, or nowhere here.
      const shown =
        waited <= SEND_FLIGHT.wait
          ? 1
          : Math.max(0, 1 - (waited - SEND_FLIGHT.wait) / LIST_MOTION.leave.duration);
      frame.value = {
        ...frame.value,
        shown,
        typed: from ?? NOWHERE,
        typedShown: 1,
        pictures: starts,
        origin,
      };
      if (shown === 0) runOnJS(done)();
      return;
    }
    let begun = clock.start;
    if (begun === 0) {
      begun = info.timestamp;
      FLIGHT_CLOCK.value = { ...clock, start: begun };
    }
    const elapsed = info.timestamp - begun;
    const t = Math.min(1, elapsed / clock.length);
    if (fieldHidden.value && t >= SEND_FLIGHT.placeholder) {
      fieldHidden.value = false;
      runOnJS(hide)(false);
    } else if (!fieldHidden.value && t < SEND_FLIGHT.placeholder && from !== null && cleared) {
      fieldHidden.value = true;
      runOnJS(hide)(true);
    }
    const measured = words === null ? null : measure(words);
    // Words that found no view of ours land on the row's right, where a bubble stands.
    const to: FlightBox =
      measured !== null
        ? { x: measured.pageX, y: measured.pageY, width: measured.width, height: measured.height }
        : from === null
          ? clock.row
          : {
              x: clock.row.x + clock.row.width - from.width - PAD.x,
              y: clock.row.y + PAD.y,
              width: from.width,
              height: from.height,
            };
    const typed = from === null ? NOWHERE : flightAt(from, { ...to, width: from.width }, t);
    const sent =
      from === null ? NOWHERE : flightAt({ ...from, width: to.width, height: to.height }, to, t);
    const pictures = starts.map((start, index) => {
      const tile = tiles[index];
      const landing = tile === undefined ? null : measure(tile);
      if (landing === null) return start;
      const own = Math.min(1, Math.max(0, (elapsed - pictureDelay(index)) / clock.length));
      return flightAt(
        start,
        { x: landing.pageX, y: landing.pageY, width: landing.width, height: landing.height },
        own,
      );
    });
    const shown =
      elapsed <= clock.hold ? 1 : Math.max(0, 1 - (elapsed - clock.hold) / SEND_FLIGHT.cross);
    frame.value = {
      shown,
      typed,
      typedShown: 1 - within(t, SEND_FLIGHT.words),
      sent,
      sentShown: within(t, SEND_FLIGHT.words),
      fill: {
        x: sent.x - PAD.x,
        y: sent.y - PAD.y,
        width: sent.width + 2 * PAD.x,
        height: sent.height + 2 * PAD.y,
      },
      fillShown: within(t, SEND_FLIGHT.fill),
      pictures,
      origin,
    };
    if (elapsed > clock.hold + SEND_FLIGHT.cross) runOnJS(done)();
  });

  const layer = useAnimatedStyle(() => ({ opacity: frame.value.shown }));
  const typedLook = launch.look;
  const sentLook = targets.look ?? typedLook;
  return (
    <Animated.View
      ref={root}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, layer]}
    >
      {typedLook !== null && sentLook !== null ? (
        <>
          <Ghost frame={frame} part="fill">
            <View style={{ flex: 1, backgroundColor: fillColor as string, borderRadius: RADIUS }} />
          </Ghost>
          <Ghost frame={frame} part="typed">
            <Text
              style={{
                fontSize: typedLook.fontSize,
                lineHeight: typedLook.lineHeight,
                fontFamily: typedLook.fontFamily,
                color: typedColor as string,
              }}
            >
              {launch.text}
            </Text>
          </Ghost>
          <Ghost frame={frame} part="sent">
            <Text
              style={{
                fontSize: sentLook.fontSize,
                lineHeight: sentLook.lineHeight,
                fontFamily: sentLook.fontFamily,
                color: (targets.look?.color ?? sentColor) as string,
              }}
            >
              {launch.text}
            </Text>
          </Ghost>
        </>
      ) : null}
      {launch.pictures.map((picture, index) => (
        <PictureGhost key={picture.key} frame={frame} index={index} uri={picture.uri} />
      ))}
    </Animated.View>
  );
}

function Ghost(props: {
  readonly frame: SharedValue<Frame>;
  readonly part: "typed" | "sent" | "fill";
  readonly children: React.ReactNode;
}) {
  const { frame, part } = props;
  const style = useAnimatedStyle(() => {
    const now = frame.value;
    const box = now[part];
    return {
      opacity: part === "typed" ? now.typedShown : part === "sent" ? now.sentShown : now.fillShown,
      width: box.width,
      ...(part === "fill" ? { height: box.height } : null),
      transform: [{ translateX: box.x - now.origin.x }, { translateY: box.y - now.origin.y }],
    };
  });
  return (
    <Animated.View style={[{ position: "absolute", left: 0, top: 0 }, style]}>
      {props.children}
    </Animated.View>
  );
}

function PictureGhost(props: {
  readonly frame: SharedValue<Frame>;
  readonly index: number;
  readonly uri: string;
}) {
  const { frame, index } = props;
  const style = useAnimatedStyle(() => {
    const now = frame.value;
    const box = now.pictures[index] ?? NOWHERE;
    return {
      width: box.width,
      height: box.height,
      transform: [{ translateX: box.x - now.origin.x }, { translateY: box.y - now.origin.y }],
    };
  });
  return (
    <Animated.View
      style={[
        { position: "absolute", left: 0, top: 0, borderRadius: TILE_RADIUS, overflow: "hidden" },
        style,
      ]}
    >
      <Image source={{ uri: props.uri }} contentFit="cover" style={{ flex: 1 }} />
    </Animated.View>
  );
}
