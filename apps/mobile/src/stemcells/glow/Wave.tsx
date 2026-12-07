// The Flying light, as the Mac's composer wears it (`apps/web/src/stemcells/glow/`): the
// provider's wash from an anchor, and a band crossing the screen once a beat on the wall clock, in
// step with the Mac's; held still out of sight, while the app is away or motion is reduced. Without
// the band it is the wash alone, with no clock and no listener.

import { useEffect, useId, useRef, useState } from "react";
import {
  Animated as RNAnimated,
  AppState,
  Easing as RNEasing,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewInstance,
  type ViewStyle,
} from "react-native";
import Animated, { FadeOut, useReducedMotion } from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { GLOW } from "../tokens";
import { stopOf } from "./colour";
import {
  BAND_LEAN,
  BEAT_POINTS,
  bandStops,
  bandWidth,
  crossing,
  rowCrossing,
  luminanceOf,
  type Rgb,
  strength,
  WASH,
  washColours,
  washEnds,
} from "./kit";

const BEAT_EASING = RNEasing.bezier(...BEAT_POINTS);
/**
 * A flying row's field, as the Mac's (`apps/web/src/stemcells/rail/cells.css`, `[data-cells-light]`):
 * the row's own shape, evenly in the provider's tone. Where it lies keeps lit rows apart.
 */
const FIELD_ALPHA = 0.13;
/** A landing ends the band: it fades as the light comes to rest. */
const BAND_ENDS = FadeOut.duration(400);

type Size = { readonly width: number; readonly height: number };

export function Wave(props: {
  /** The provider's tone. */
  readonly tone: Rgb;
  /** The surface it lights, and the ink drawn on it. */
  readonly glass: Rgb;
  readonly ink: Rgb;
  /** Where the composer's wash is deepest, from the left of what it fills. */
  readonly anchorX?: number;
  /** Where it lies: absolutely, over what it fills. */
  readonly fill: ViewStyle;
  /** Whether what it lights can be seen. */
  readonly inSight: boolean;
  /** The band crossing on the beat; without it the wash rests. On by default. */
  readonly band?: boolean;
  /** A row's field: its tone even over what it fills, where the wash would fade across it. */
  readonly field?: boolean;
}) {
  // react-native-svg reads a gradient's `url(#…)` by id: no colons in it.
  const id = useId().replaceAll(":", "");
  const [size, setSize] = useState<Size | null>(null);
  return (
    <View
      pointerEvents="none"
      style={props.fill}
      onLayout={({ nativeEvent: { layout } }) =>
        setSize((before) =>
          before?.width === layout.width && before.height === layout.height
            ? before
            : { width: layout.width, height: layout.height },
        )
      }
    >
      {size === null || size.width === 0 ? null : (
        <>
          {props.field === true ? (
            <Field tone={props.tone} size={size} />
          ) : (
            <Wash id={`${id}-wash`} tone={props.tone} size={size} anchorX={props.anchorX ?? 0} />
          )}
          {props.band === false ? null : (
            <Crossing
              id={`${id}-band`}
              tone={props.tone}
              glass={props.glass}
              ink={props.ink}
              size={size}
              inSight={props.inSight}
              row={props.field === true}
            />
          )}
        </>
      )}
    </View>
  );
}

/** The band crossing the screen once a beat on the wall clock, over what the wash fills. */
function Crossing(props: {
  readonly id: string;
  readonly tone: Rgb;
  readonly glass: Rgb;
  readonly ink: Rgb;
  readonly size: Size;
  readonly inSight: boolean;
  /** Over one list row: across the row alone, slowly. */
  readonly row: boolean;
}) {
  const box = useRef<ViewInstance>(null);
  const [left, setLeft] = useState<number | null>(null);
  const screen = useWindowDimensions().width;
  const reduced = useReducedMotion();
  const awake = useAwake();
  // Use RN's native-driver Animated rather than Reanimated `withRepeat`: with Reanimated commit
  // pausing disabled on iOS, continuous Reanimated frames starve React's JS commits beside heavy chats.
  const [x] = useState(() => new RNAnimated.Value(0));
  const band = bandWidth(props.size);
  const path = props.row
    ? rowCrossing(props.size.width, band)
    : left === null
      ? null
      : crossing(screen, left, band / 2);
  const from = path?.from ?? null;
  const to = path?.to ?? null;
  const runs = props.inSight && awake && !reduced;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Run the band on the wall clock's beat while the light can be seen; hold it off otherwise.
  useEffect(() => {
    if (from === null || to === null) return;
    x.setValue(from);
    if (!runs) return;
    const period = GLOW.pass + GLOW.rest;
    const pass = RNAnimated.timing(x, {
      toValue: to,
      duration: GLOW.pass,
      easing: BEAT_EASING,
      useNativeDriver: true,
    });
    const back = RNAnimated.sequence([
      RNAnimated.delay(GLOW.rest),
      RNAnimated.timing(x, { toValue: from, duration: 0, useNativeDriver: true }),
    ]);
    const animation = RNAnimated.sequence([
      RNAnimated.delay((period - (Date.now() % period)) % period),
      RNAnimated.loop(RNAnimated.sequence([pass, back])),
    ]);
    animation.start();
    return () => animation.stop();
  }, [runs, from, to, x]);
  return (
    <Animated.View pointerEvents="none" style={StyleSheet.absoluteFill} exiting={BAND_ENDS}>
      <View
        ref={box}
        style={StyleSheet.absoluteFill}
        onLayout={() =>
          box.current?.measureInWindow((at, _top, width) => {
            if (width > 0) setLeft(at);
          })
        }
      />
      <RNAnimated.View
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: band,
          height: props.size.height,
          transform: [{ translateX: x }, { skewX: `${-BAND_LEAN}rad` }],
        }}
      >
        <Band
          id={props.id}
          tone={props.tone}
          alpha={strength(
            props.tone,
            props.glass,
            luminanceOf(props.ink) > luminanceOf(props.glass),
          )}
          width={band}
          height={props.size.height}
        />
      </RNAnimated.View>
    </Animated.View>
  );
}

/** The provider's colour washed across from the anchor, deepest there. */
function Wash(props: {
  readonly id: string;
  readonly tone: Rgb;
  readonly size: Size;
  readonly anchorX: number;
}) {
  const { width, height } = props.size;
  const anchor = { x: props.anchorX, y: height / 2 };
  const { far } = washEnds(props.size, anchor);
  const colours = washColours(props.tone);
  return (
    <Svg width={width} height={height} style={{ position: "absolute" }}>
      <Defs>
        <LinearGradient
          id={props.id}
          gradientUnits="userSpaceOnUse"
          x1={anchor.x}
          y1={anchor.y}
          x2={far.x}
          y2={far.y}
        >
          {WASH.map((stop, i) => {
            const { color, opacity } = stopOf(colours[i]!);
            return <Stop key={stop.at} offset={stop.at} stopColor={color} stopOpacity={opacity} />;
          })}
        </LinearGradient>
      </Defs>
      <Rect width={width} height={height} fill={`url(#${props.id})`} />
    </Svg>
  );
}

/** A row's field: its tone, even. */
function Field(props: { readonly tone: Rgb; readonly size: Size }) {
  return (
    <View
      style={{
        position: "absolute",
        width: props.size.width,
        height: props.size.height,
        backgroundColor: `rgba(${props.tone.join(", ")}, ${FIELD_ALPHA})`,
      }}
    />
  );
}

/** The band: the tone in a raised cosine, its edges turned a little round the hue. */
function Band(props: {
  readonly id: string;
  readonly tone: Rgb;
  readonly alpha: number;
  readonly width: number;
  readonly height: number;
}) {
  return (
    <Svg width={props.width} height={props.height}>
      <Defs>
        <LinearGradient id={props.id} x1={0} y1={0} x2={1} y2={0}>
          {bandStops(props.tone, props.alpha).map((stop) => {
            const { color, opacity, offset } = stopOf(stop);
            return <Stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity} />;
          })}
        </LinearGradient>
      </Defs>
      <Rect width={props.width} height={props.height} fill={`url(#${props.id})`} />
    </Svg>
  );
}

/** Whether the app is in front; a return starts the beat again where the wall clock is. */
function useAwake(): boolean {
  const [awake, setAwake] = useState(AppState.currentState === "active");
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Follow the app in and out of the front, so the band holds while it's away and rejoins the beat on return.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => setAwake(next === "active"));
    return () => subscription.remove();
  }, []);
  return awake;
}
