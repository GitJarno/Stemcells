// The Machines face while a battery leads it: an upright power cell matching the 30-point height
// of the plan discs beside it, with rising liquid, meniscus, and the charging bolt neatly tucked
// under the figure so 3 digits never crowd. It only redraws: nothing here moves.

import { useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, ClipPath, Defs, G, Line, Path, Rect } from "react-native-svg";
import { useResolveClassNames } from "uniwind";

import { useAppearancePreferences } from "../upstream/battery";
import { AppText } from "../upstream/cells";
import { batteryFaceLook, CELL_BODY } from "./face";
import type { MachineBattery } from "./marks";

/** Upright power cell matching the 30pt plan disc height (28×32 viewBox scaled to 26.25×30). */
const WIDTH = 26.25;
const HEIGHT = 30;
const QUIET_NUMBER_OPACITY = 0.45;
const NUMBERS = { fontVariant: ["tabular-nums" as const] };

export function BatteryFace(props: {
  readonly battery: MachineBattery;
  /** The colour of the dot on its corner, while a drive runs low. */
  readonly dot?: string | null;
  /** The home is narrowed to some machines: the outline takes the accent, as a picked project's mark does. */
  readonly picked?: boolean;
}) {
  const clipId = useId();
  const { themeAppearance } = useAppearancePreferences();
  const ink = String(useResolveClassNames("text-foreground").color ?? "#000000");
  const accent = String(useResolveClassNames("text-primary").color ?? ink);
  const look = batteryFaceLook(props.battery, themeAppearance);
  const dark = themeAppearance === "dark";
  const rimInk = props.picked ? accent : (look.rimColour ?? ink);
  const rimOpacity = props.picked
    ? 1
    : look.rimColour !== null
      ? 0.92
      : look.quiet
        ? 0.28
        : dark
          ? 0.34
          : 0.26;
  const wellOpacity = dark ? 0.08 : 0.06;
  const fillBottom = CELL_BODY.y + CELL_BODY.height;
  const fillY = look.fill === null ? fillBottom : fillBottom - look.fill;
  const bodyTop = (CELL_BODY.y / 32) * HEIGHT;
  const bodyHeight = (CELL_BODY.height / 32) * HEIGHT;
  return (
    <View style={{ width: WIDTH, height: HEIGHT }}>
      <Svg width={WIDTH} height={HEIGHT} viewBox="0 0 28 32" style={StyleSheet.absoluteFill}>
        <Defs>
          <ClipPath id={clipId}>
            <Rect
              x={CELL_BODY.x}
              y={CELL_BODY.y}
              width={CELL_BODY.width}
              height={CELL_BODY.height}
              rx={CELL_BODY.rx}
            />
          </ClipPath>
        </Defs>
        <Rect
          x={9.8}
          y={1.8}
          width={8.4}
          height={2.2}
          rx={1.1}
          fill={rimInk}
          fillOpacity={rimOpacity}
        />
        <Rect
          x={CELL_BODY.x}
          y={CELL_BODY.y}
          width={CELL_BODY.width}
          height={CELL_BODY.height}
          rx={CELL_BODY.rx}
          fill={ink}
          fillOpacity={wellOpacity}
        />
        {look.fill === null ? null : (
          <G clipPath={`url(#${clipId})`}>
            <Rect
              x={CELL_BODY.x}
              y={fillY}
              width={CELL_BODY.width}
              height={look.fill + 1}
              fill={look.fillColour ?? ink}
              fillOpacity={look.fillOpacity}
            />
            {look.meniscus ? (
              <Line
                x1={CELL_BODY.x}
                y1={fillY}
                x2={CELL_BODY.x + CELL_BODY.width}
                y2={fillY}
                stroke={look.fillColour ?? ink}
                strokeWidth={1.2}
              />
            ) : null}
          </G>
        )}
        <Rect
          x={CELL_BODY.x}
          y={CELL_BODY.y}
          width={CELL_BODY.width}
          height={CELL_BODY.height}
          rx={CELL_BODY.rx}
          fill="none"
          stroke={rimInk}
          strokeOpacity={rimOpacity}
          strokeWidth={1.2}
        />
        {look.bolt ? (
          <Path d="M14.9 20.5 12.4 24.0h1.5l-.6 2.8 2.5-3.5h-1.5z" fill={look.fillColour ?? ink} />
        ) : null}
        {props.dot ? <Circle cx={24.2} cy={5.6} r={3} fill={props.dot} /> : null}
      </Svg>
      {/* The number is type, not a drawing, centred inside the cell body above the charging bolt. */}
      <View
        className="absolute items-center justify-center"
        style={{
          left: 0,
          right: 0,
          top: bodyTop,
          height: bodyHeight,
          paddingBottom: look.bolt ? 5 : 0,
        }}
      >
        <AppText
          allowFontScaling={false}
          className="font-t3-bold text-foreground"
          style={[
            NUMBERS,
            {
              fontSize: props.battery.percent >= 100 ? 8.4 : 9.2,
              lineHeight: 11,
              letterSpacing: -0.4,
            },
            look.numberColour === null ? null : { color: look.numberColour },
            look.quiet ? { opacity: QUIET_NUMBER_OPACITY } : null,
          ]}
        >
          {props.battery.percent}
        </AppText>
      </View>
    </View>
  );
}
