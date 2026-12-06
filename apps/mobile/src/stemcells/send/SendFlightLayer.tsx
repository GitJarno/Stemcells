// The send's ghosts over a chat (`motion/sendFlight.ts`): the typed words stand at the tap while
// the keyboard takes the field down, then lean and rise into the new message as its bubble fills;
// each picture flies from its tile. Landings are measured every frame and ridden as the feed moves.
import { Image } from "expo-image";
import { useEffect, useSyncExternalStore } from "react";
import { StyleSheet, Text, type TextLayoutEvent, View } from "react-native";
import Animated, {
  measure,
  runOnJS,
  runOnUI,
  type SharedValue,
  useAnimatedRef,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
} from "react-native-reanimated";
import { useResolveClassNames } from "uniwind";

import {
  type FlightBox,
  flightFor,
  flightRiding,
  LIST_MOTION,
  pictureDelay,
  SEND_FLIGHT,
  wayBetween,
  within,
} from "../line/kit";
import { useComposerDraft } from "../upstream/sendFlight";
import { feedLag, type FeedScroll, useFeedScroll } from "./feedScroll";
import { feedDrawn, subscribeFeedScrolls } from "./feedScrollRef";
import { estimateFieldScroll, fieldScroll } from "./fieldScroll";
import {
  endLaunch,
  holdLayer,
  type Launch,
  launchesForThread,
  stood,
  subscribeLaunch,
} from "./launch";
import { useFarSendVeil } from "./FarSendVeil";
import { usePinHold } from "./PinHold";
import { hideField } from "./probes";
import { type Clock, FLIGHT_CLOCK, FLIGHT_FROM, forgetTargets, useTargets } from "./targets";

/** The bubble's room round its words, and its corners (`ThreadFeed.tsx`'s user bubble). */
const PAD = { x: 14, y: 10 };
const RADIUS = 20;
const TILE_RADIUS = 14;
/**
 * Upstream's fold of a long message (`CollapsibleUserMessageBody.tsx`): words twice its height
 * or taller show only its height, over a row that opens them.
 */
const FOLD = 176;
const FOLD_ROW = 50;

function folded(words: FlightBox): boolean {
  "worklet";
  return words.height >= FOLD * 2;
}

/**
 * `box`, no lower than `y`: while the feed brings a message up from behind the composer, no ghost
 * sinks below where it left on its way there, as on the Mac.
 */
function notBelow(box: FlightBox, y: number): FlightBox {
  "worklet";
  return box.y > y ? { ...box, y } : box;
}

/** What shows of the message's words: the ghosts land on it. */
function showing(words: FlightBox): FlightBox {
  "worklet";
  return folded(words) ? { ...words, height: FOLD } : words;
}

interface Frame {
  readonly shown: number;
  /** The words show only through this: the editor at first, the message's words as they show. */
  readonly seen: FlightBox;
  /** How far the editor had scrolled the typed words. */
  readonly lift: number;
  readonly typed: FlightBox;
  readonly typedShown: number;
  readonly sent: FlightBox;
  readonly sentShown: number;
  readonly fill: FlightBox;
  readonly fillShown: number;
  readonly pictures: ReadonlyArray<FlightBox>;
  readonly origin: { readonly x: number; readonly y: number };
}

const NOWHERE = { x: 0, y: 0, width: 0, height: 0 };

function boxOf(measured: { pageX: number; pageY: number; width: number; height: number } | null) {
  "worklet";
  return measured === null || measured.width === 0
    ? null
    : { x: measured.pageX, y: measured.pageY, width: measured.width, height: measured.height };
}

function without<T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> {
  "worklet";
  const kept: Record<string, T> = {};
  for (const name of Object.keys(record)) if (name !== key) kept[name] = record[name]!;
  return kept;
}

/** How long the ghosts wait in the air for where their message lands before they give up (ms). */
const TAKEOFF_WAIT = 300;

/** How long landed ghosts wait for a new feed to draw its rows before they go anyway (ms). */
const DRAWN_WAIT = 1500;

/**
 * How UIKit draws a scroll it was told to animate: the place jumps at once, the screen gets there
 * over this long (ms), easing out on a quarter sine (measured). A row moving further than `JUMP`
 * in a frame is taken for one; a finger's scroll moves less.
 */
const SLIDE = 250;
const JUMP = 24;

/** How far the screen still has to slide (px) to catch up with a jump `slide` made. */
function behind(slide: { x: number; y: number; at: number }, now: number) {
  "worklet";
  const through = (now - slide.at) / SLIDE;
  if (through >= 1) return { x: 0, y: 0 };
  const left = 1 - Math.sin((Math.max(0, through) * Math.PI) / 2);
  return { x: slide.x * left, y: slide.y * left };
}

function amend(key: string, change: Partial<Clock>) {
  "worklet";
  const was = FLIGHT_CLOCK.value[key];
  if (was !== undefined)
    FLIGHT_CLOCK.value = { ...FLIGHT_CLOCK.value, [key]: { ...was, ...change } };
}

export function SendFlightLayer(props: { readonly threadKey: string }) {
  const launches = useSyncExternalStore(subscribeLaunch, () => launchesForThread(props.threadKey));
  const feed = useFeedScroll(props.threadKey);
  usePinHold(props.threadKey, feed);
  useFarSendVeil(props.threadKey, feed);
  const drawn = useSyncExternalStore(subscribeFeedScrolls, () => feedDrawn(props.threadKey));
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Tells the composer this chat draws sends' ghosts while it is on screen.
  useEffect(() => holdLayer(props.threadKey), [props.threadKey]);
  return (
    <>
      {launches.map((made) => (
        <Flight key={made.id} launch={made} feed={feed} drawn={drawn} />
      ))}
    </>
  );
}

function Flight(props: {
  readonly launch: Launch;
  readonly feed: FeedScroll;
  readonly drawn: boolean;
}) {
  const { launch, feed, drawn } = props;
  const root = useAnimatedRef<View>();
  const targets = useTargets(launch.id);
  const fillColor = useResolveClassNames("bg-user-bubble").backgroundColor;
  const sentColor = useResolveClassNames("text-user-bubble-foreground").color;
  const typedColor = useResolveClassNames("text-foreground").color;
  const frame = useSharedValue<Frame>({
    shown: 0,
    seen: NOWHERE,
    lift: 0,
    typed: NOWHERE,
    typedShown: 1,
    sent: NOWHERE,
    sentShown: 0,
    fill: NOWHERE,
    fillShown: 0,
    pictures: launch.pictures.map(() => NOWHERE),
    origin: { x: 0, y: 0 },
  });
  // The composer clears a moment after Send; a send no message takes leaves where it stands.
  const draft = useComposerDraft(launch.draftKey);
  const cleared = draft.text.trim() === "" && draft.attachments.length === 0;
  const { fields, id } = launch;
  const key = String(id);
  const words = targets.words;
  const tiles = targets.pictures;
  const sentLine = targets.look?.lineHeight ?? launch.look?.lineHeight ?? 0;
  const oneLine = !launch.text.includes("\n");
  const born = useSharedValue(0);
  const standing = useSharedValue(false);
  const clearedAt = useSharedValue(0);
  const awaited = useSharedValue(0);
  const lastWords = useSharedValue<FlightBox | null>(null);
  const lastPictures = useSharedValue<ReadonlyArray<FlightBox | null>>([]);
  const lastPlace = useSharedValue<FlightBox | null>(null);
  const lastScrollY = useSharedValue<number | null>(null);
  const slide = useSharedValue({ x: 0, y: 0, at: 0 });
  const fieldBack = useSharedValue(false);
  const finished = useSharedValue(false);
  // Seeded synchronously from editor geometry so frame 1 stands immediately; refined on `onTextLayout`.
  const lift = useSharedValue(estimateFieldScroll(launch.text, launch.editor, launch.look));
  const typedEditor = launch.editor;
  const onTypedLayout = (event: TextLayoutEvent) => {
    if (typedEditor === null) return;
    lift.set(fieldScroll(event.nativeEvent.lines, typedEditor));
  };
  const shows = useSharedValue(drawn);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Hands the feed's drawing its rows to the flight's frames on the UI thread.
  useEffect(() => shows.set(drawn), [shows, drawn]);
  const showField = () => hideField(fields, id, false);
  const onStood = () => stood(id);
  const done = () => {
    hideField(fields, id, false);
    endLaunch(id);
    forgetTargets(id);
    runOnUI(() => {
      "worklet";
      FLIGHT_FROM.value = without(FLIGHT_FROM.value, key);
      FLIGHT_CLOCK.value = without(FLIGHT_CLOCK.value, key);
    })();
  };

  // A flight outlives its view being drawn again (its clock is global); a chat left mid-flight
  // gives its field back, and the flight ends when the chat shows again.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Gives the composer's field back when this view goes.
  useEffect(() => () => hideField(fields, id, false), [fields, id]);

  useFrameCallback((info) => {
    "worklet";
    if (finished.value) return;
    const here = measure(root);
    const left = FLIGHT_FROM.value[key];
    if (here === null || left === undefined) return;
    const now = info.timestamp;
    if (born.value === 0) born.value = now;
    const origin = { x: here.pageX, y: here.pageY };
    // The typed words stand once they show the lines the editor showed.
    if (lift.value < 0) {
      if (now - born.value > SEND_FLIGHT.longest) {
        finished.value = true;
        runOnJS(done)();
      }
      return;
    }
    const field = left.seen ?? left.words ?? NOWHERE;
    const stand = (shown: number) => {
      frame.value = {
        ...frame.value,
        shown,
        seen: field,
        lift: lift.value,
        typed: left.words ?? NOWHERE,
        typedShown: 1,
        pictures: left.pictures,
        origin,
      };
      if (shown === 0) {
        finished.value = true;
        runOnJS(done)();
      }
    };
    let clock = FLIGHT_CLOCK.value[key];
    if (clock === undefined) {
      // Standing on the typed words, which the field hides only once this frame is drawn.
      if (!standing.value) {
        standing.value = true;
        runOnJS(onStood)();
      }
      let shown = 1;
      if (cleared) {
        if (clearedAt.value === 0) clearedAt.value = now;
        const waited = now - clearedAt.value - SEND_FLIGHT.wait;
        // No message took this send in time: it went to a queue, or nowhere here.
        if (waited > 0 && !fieldBack.value) {
          fieldBack.value = true;
          runOnJS(showField)();
        }
        shown = Math.max(0, 1 - Math.max(0, waited) / LIST_MOTION.leave.duration);
      } else if (now - born.value > SEND_FLIGHT.longest) {
        shown = 0;
      }
      stand(shown);
      return;
    }

    // A target that can't be measured for a frame keeps its last place, so nothing snaps. Where
    // the feed is drawn, not where its rows last measured, while the keyboard scrolls it.
    const drawn = feedLag(feed);
    const inFeed = (box: FlightBox | null) =>
      box === null ? null : { ...box, x: box.x + drawn.x, y: box.y + drawn.y };
    let landing = words === null ? null : inFeed(boxOf(measure(words)));
    if (landing === null) landing = lastWords.value;
    else lastWords.value = landing;
    const lastSeen = lastPictures.value;
    const places = left.pictures.map((_, index) => {
      const tile = tiles[index];
      return (tile === undefined ? null : inFeed(boxOf(measure(tile)))) ?? lastSeen[index] ?? null;
    });
    lastPictures.value = places;
    const place = left.words === null ? (places[0] ?? null) : landing;

    if (clock.flight === null) {
      // The message's row is drawn a frame or two before the list places it: the ghosts wait in
      // the air for where its words land, and give up if that never comes.
      if (awaited.value === 0) awaited.value = now;
      if (place === null || clock.landedAt !== 0) {
        const late = now - awaited.value - TAKEOFF_WAIT;
        if (late > 0 && clock.landedAt === 0) {
          amend(key, { landedAt: now });
          if (!fieldBack.value) {
            fieldBack.value = true;
            runOnJS(showField)();
          }
        }
        stand(late > 0 ? Math.max(0, 1 - late / LIST_MOTION.leave.duration) : 1);
        return;
      }
      const start = left.words ?? left.pictures[0] ?? place;
      clock = {
        ...clock,
        flight: flightFor(wayBetween(start, place)),
        start: now,
        wordsThen: landing,
        picturesThen: places,
      };
      amend(key, clock);
    }
    const flight = clock.flight;
    if (flight === null || place === null) return;
    const ms = now - clock.start;
    const hold = flight.length + pictureDelay(Math.max(0, left.pictures.length - 1));
    if (!fieldBack.value && ms >= SEND_FLIGHT.placeholder[0] * flight.scale) {
      fieldBack.value = true;
      runOnJS(showField)();
    }

    // The feed scrolls itself on (to its end, once the keyboard has gone): its rows' places jump
    // there at once while the screen slides there, so the ghosts slide with the screen. An in-place
    // layout change with an unchanged scroll offset (such as a fold or attachment box) is not a slide.
    const scrollY = feed.offset.value?.y ?? null;
    const prevScrollY = lastScrollY.value;
    lastScrollY.value = scrollY;
    const scrolledJump =
      scrollY === null || prevScrollY === null || Math.abs(scrollY - prevScrollY) > JUMP / 2;
    const was = lastPlace.value;
    lastPlace.value = place;
    if (was !== null && scrolledJump) {
      const dx = place.x - was.x;
      const dy = place.y - was.y;
      if (Math.abs(dx) > JUMP || Math.abs(dy) > JUMP) {
        const still = behind(slide.value, now);
        slide.value = { x: still.x + dx, y: still.y + dy, at: now };
      }
    }
    const lag = behind(slide.value, now);
    const shift = (box: FlightBox) => ({ ...box, x: box.x - lag.x, y: box.y - lag.y });

    const from = left.words;
    const below = from === null ? Infinity : from.y;
    const to = landing === null ? null : notBelow(shift(landing), below);
    const risen = landing === null || shift(landing).y <= below;
    const then = clock.wordsThen === null ? to : notBelow(clock.wordsThen, below);
    const typed =
      from === null || to === null || then === null
        ? NOWHERE
        : flightRiding(
            from,
            { ...then, width: from.width },
            { ...to, width: from.width },
            ms,
            flight,
          );
    const sent =
      from === null || to === null || then === null
        ? NOWHERE
        : flightRiding({ ...from, width: to.width, height: to.height }, then, to, ms, flight);
    const seen =
      to === null || then === null
        ? field
        : flightRiding(field, showing(then), showing(to), ms, flight);
    const bubble = to === null ? sent.height : folded(to) ? FOLD + FOLD_ROW : to.height;
    const handed = within(ms, SEND_FLIGHT.words, flight);
    // On one line both ways the message's words come in over the typed ones, which go once
    // covered; words that wrap differently cross over.
    const covered = oneLine && to !== null && to.height <= sentLine * 1.5;
    const tall = to !== null && sentLine > 0 && to.height > sentLine * 1.5;
    const filled = within(ms, tall ? SEND_FLIGHT.fillTall : SEND_FLIGHT.fill, flight);
    const firsts = clock.picturesThen;
    const shifted = places.map((at) => (at === null ? null : shift(at)));
    const starts = shifted.map((at, index) => firsts[index] ?? at);
    const pictures = left.pictures.map((start, index) => {
      const now = shifted[index] ?? null;
      const was = starts[index] ?? null;
      const at = now === null ? null : notBelow(now, start.y);
      const first = was === null ? null : notBelow(was, start.y);
      return at === null || first === null
        ? start
        : flightRiding(start, first, at, ms - pictureDelay(index), flight);
    });
    if (starts.some((first, index) => first !== (firsts[index] ?? null))) {
      amend(key, { picturesThen: starts });
    }

    // The ghosts land once their flight is over, the screen has stopped sliding under them, the
    // message has come up to them and the feed draws its rows: it shows under them on Change,
    // then they go.
    let landedAt = clock.landedAt;
    if (
      landedAt === 0 &&
      ms >= hold &&
      lag.x === 0 &&
      lag.y === 0 &&
      (risen || ms - hold > DRAWN_WAIT) &&
      (shows.value || ms - hold > DRAWN_WAIT)
    ) {
      landedAt = now;
      amend(key, { landedAt });
    }
    const gone = landedAt === 0 ? 0 : now - landedAt - SEND_FLIGHT.cross;
    frame.value = {
      shown: gone <= 0 ? 1 : Math.max(0, 1 - gone / SEND_FLIGHT.cross),
      seen,
      lift: lift.value,
      typed,
      typedShown: covered ? (handed < 1 ? 1 : 0) : 1 - handed,
      sent,
      sentShown: handed,
      fill: {
        x: sent.x - PAD.x,
        y: sent.y - PAD.y,
        width: sent.width + 2 * PAD.x,
        height: bubble + 2 * PAD.y,
      },
      fillShown: from === null ? 0 : 1 - (1 - filled) * (1 - filled),
      pictures,
      origin,
    };
    if (gone > SEND_FLIGHT.cross) {
      finished.value = true;
      runOnJS(done)();
    }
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
              onTextLayout={onTypedLayout}
              style={{
                width: launch.editor?.width,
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
    const box = part === "fill" ? now.fill : now.seen;
    return {
      opacity: part === "typed" ? now.typedShown : part === "sent" ? now.sentShown : now.fillShown,
      width: box.width,
      height: box.height,
      transform: [{ translateX: box.x - now.origin.x }, { translateY: box.y - now.origin.y }],
    };
  });
  // The words stand where they would unclipped, and show only through the window round them.
  const words = useAnimatedStyle(() => {
    const now = frame.value;
    const box = part === "sent" ? now.sent : now.typed;
    return {
      ...(part === "sent" ? { width: box.width } : null),
      transform: [
        { translateX: box.x - now.seen.x },
        { translateY: box.y - now.seen.y - (part === "typed" ? now.lift : 0) },
      ],
    };
  });
  return (
    <Animated.View
      style={[{ position: "absolute", left: 0, top: 0 }, part === "fill" ? null : CLIPS, style]}
    >
      {part === "fill" ? (
        props.children
      ) : (
        <Animated.View style={[{ position: "absolute", left: 0, top: 0 }, words]}>
          {props.children}
        </Animated.View>
      )}
    </Animated.View>
  );
}

const CLIPS = { overflow: "hidden" } as const;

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
