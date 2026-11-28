// The Machines face while a battery leads it: a battery with its number inside, 30 by 15 points
// and a nub, so it reads as one family with the plan ring beside it. It only redraws: nothing
// here moves.

import { StyleSheet, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { useResolveClassNames } from "uniwind";

import { useAppearancePreferences } from "../upstream/battery";
import { AppText } from "../upstream/cells";
import { batteryFaceLook } from "./face";
import type { MachineBattery } from "./marks";

/** The battery is drawn in a box 33 by 16; around it, room for the dot on its corner. */
const WIDTH = 36;
const HEIGHT = 20;
const LEFT = 1.5;
const TOP = 2;
const BODY = { left: LEFT, top: TOP, width: 30, height: 16 } as const;
const LINE_OPACITY = 0.55;
const QUIET_LINE_OPACITY = 0.3;
const QUIET_NUMBER_OPACITY = 0.45;
const NUMBERS = { fontVariant: ["tabular-nums" as const] };

export function BatteryFace(props: {
  readonly battery: MachineBattery;
  /** The colour of the dot on its corner, while a drive runs low. */
  readonly dot?: string | null;
  /** The home is narrowed to some machines: the outline takes the accent, as a picked project's mark does. */
  readonly picked?: boolean;
}) {
  const { themeAppearance } = useAppearancePreferences();
  const ink = String(useResolveClassNames("text-foreground").color ?? "#000000");
  const accent = String(useResolveClassNames("text-primary").color ?? ink);
  const look = batteryFaceLook(props.battery, themeAppearance);
  const line = props.picked ? 1 : look.quiet ? QUIET_LINE_OPACITY : LINE_OPACITY;
  const lineInk = props.picked ? accent : ink;
  return (
    <View style={{ width: WIDTH, height: HEIGHT }}>
      <Svg
        width={WIDTH}
        height={HEIGHT}
        viewBox={`${-LEFT} ${-TOP} ${WIDTH} ${HEIGHT}`}
        style={StyleSheet.absoluteFill}
      >
        <Rect
          x={0.65}
          y={1.15}
          width={28.7}
          height={13.7}
          rx={4.2}
          fill="none"
          stroke={lineInk}
          strokeOpacity={line}
          strokeWidth={1.3}
        />
        <Path
          d="M31 5.6v4.8c.9-.3 1.5-1.2 1.5-2.4s-.6-2.1-1.5-2.4z"
          fill={lineInk}
          fillOpacity={line}
        />
        {look.fill === null ? null : (
          <Rect
            x={2}
            y={2.5}
            width={look.fill}
            height={11}
            rx={2.6}
            fill={look.fillColour ?? ink}
            fillOpacity={look.fillOpacity}
          />
        )}
        {props.dot ? <Circle cx={30.5} cy={1.5} r={3.2} fill={props.dot} /> : null}
      </Svg>
      {/* The number is type, not a drawing, and the bolt its sibling: a view inside text drifts. */}
      <View className="absolute flex-row items-center justify-center" style={BODY}>
        <AppText
          allowFontScaling={false}
          className="font-t3-bold text-foreground"
          style={[
            NUMBERS,
            { fontSize: 10, lineHeight: 12, letterSpacing: -0.3 },
            look.numberColour === null ? null : { color: look.numberColour },
            look.quiet ? { opacity: QUIET_NUMBER_OPACITY } : null,
          ]}
        >
          {props.battery.percent}
        </AppText>
        {look.bolt ? (
          <Svg width={4.4} height={8.5} viewBox="0 0 4.4 8.5" style={{ marginLeft: 1.5 }}>
            <Path d="M3.2 0 0 4.8h2.1l-.9 3.7L4.4 3.8H2.3z" fill={ink} />
          </Svg>
        ) : null}
      </View>
    </View>
  );
}
