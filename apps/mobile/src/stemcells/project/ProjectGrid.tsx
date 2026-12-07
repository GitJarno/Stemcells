// Responsive project profile grid for the mobile new-chat project picker (`ProjectSignals.tsx`).
// Each card pairs a full-bleed color-coded banner carrying a deterministic Stemcells motif, a
// crisp overlapping squircle portrait on the left, a prominent top-right pin badge when pinned,
// and a clean left-aligned title and live activity line below.

import * as Haptics from "expo-haptics";
import { useId, useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Polygon,
  Rect,
  Stop,
} from "react-native-svg";

import { MARK_CORNER } from "../../../../../stemcells/brand/projectMark.ts";
import { entering } from "../home/listMotion";
import { DONE, NEEDS_YOU, WORKING } from "../tokens";
import { useProjectMarkLook } from "../upstream/projectMark";
import {
  AppText,
  groupIconFallbacks,
  type HomeProjectScope,
  SymbolView,
  useThemeAppearance,
} from "../upstream/projectPicker";
import type { ProjectPulse, ProjectPulseMood, ProjectRefs } from "../upstream/projectUse";
import { projectBannerOf, type ProjectBannerSpec } from "./bannerArt";
import { projectGridMetrics } from "./pickerLayout";
import { ProjectMarkFrame } from "./ProjectMark";

const CARD_RADIUS = 18;
const PORTRAIT_RING = 2.5;
const PRESS_IN = { duration: 120, easing: Easing.out(Easing.cubic) };
const PRESS_OUT = { duration: 140, easing: Easing.out(Easing.cubic) };
const PRESS_SCALE = 0.96;

const MOOD_COLOR: Readonly<Record<ProjectPulseMood, string>> = {
  "needs-you": NEEDS_YOU,
  working: WORKING,
  awake: DONE,
};

function BannerMotifArtwork(props: {
  readonly spec: ProjectBannerSpec;
  readonly width: number;
  readonly height: number;
  readonly isDark: boolean;
}) {
  const { spec, width, height, isDark } = props;
  const uid = useId().replaceAll(":", "");
  const gradId = `bg-${uid}`;
  const sheenId = `sh-${uid}`;
  const ink = spec.inkColor;
  const strokeOpacity = spec.isOwn ? 0.2 : isDark ? 0.22 : 0.26;
  const fillOpacity = spec.isOwn ? 0.11 : isDark ? 0.12 : 0.15;
  const v = spec.variant;

  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor={spec.baseColor} stopOpacity={1} />
          <Stop offset="100%" stopColor={spec.baseColor} stopOpacity={1} />
        </LinearGradient>
        <LinearGradient id={sheenId} x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={isDark ? 0.1 : 0.22} />
          <Stop offset="52%" stopColor="#000000" stopOpacity={isDark ? 0.14 : 0.02} />
          <Stop offset="100%" stopColor="#000000" stopOpacity={isDark ? 0.34 : 0.16} />
        </LinearGradient>
      </Defs>

      <Rect x={0} y={0} width={width} height={height} fill={`url(#${gradId})`} />
      <Rect x={0} y={0} width={width} height={height} fill={`url(#${sheenId})`} />

      {spec.motif === "contours" ? (
        <>
          <Path
            d={`M ${-10} ${height * (0.72 + v * 0.12)} C ${width * 0.28} ${height * (0.28 - v * 0.12)}, ${width * 0.62} ${height * (0.95 - v * 0.15)}, ${width + 10} ${height * (0.34 + v * 0.14)}`}
            fill="none"
            stroke={ink}
            strokeOpacity={strokeOpacity}
            strokeWidth={1.35}
          />
          <Path
            d={`M ${-10} ${height * (0.95 + v * 0.08)} C ${width * 0.32} ${height * (0.52 - v * 0.1)}, ${width * 0.66} ${height * (1.1 - v * 0.14)}, ${width + 10} ${height * (0.58 + v * 0.12)}`}
            fill="none"
            stroke={ink}
            strokeOpacity={strokeOpacity * 0.72}
            strokeWidth={1.15}
          />
          <Path
            d={`M ${width * 0.15} ${-4} C ${width * 0.48} ${height * (0.34 + v * 0.1)}, ${width * 0.74} ${height * 0.12}, ${width + 10} ${height * 0.18}`}
            fill="none"
            stroke={ink}
            strokeOpacity={strokeOpacity * 0.55}
            strokeWidth={1}
          />
        </>
      ) : spec.motif === "constellation" ? (
        <>
          <Line
            x1={width * 0.44}
            y1={height * (0.28 + v * 0.16)}
            x2={width * 0.66}
            y2={height * (0.64 - v * 0.12)}
            stroke={ink}
            strokeOpacity={strokeOpacity * 0.65}
            strokeWidth={1}
          />
          <Line
            x1={width * 0.66}
            y1={height * (0.64 - v * 0.12)}
            x2={width * 0.84}
            y2={height * (0.32 + v * 0.14)}
            stroke={ink}
            strokeOpacity={strokeOpacity * 0.65}
            strokeWidth={1}
          />
          <Circle
            cx={width * 0.44}
            cy={height * (0.28 + v * 0.16)}
            r={2.2}
            fill={ink}
            fillOpacity={strokeOpacity * 1.4}
          />
          <Circle
            cx={width * 0.66}
            cy={height * (0.64 - v * 0.12)}
            r={2.6}
            fill={ink}
            fillOpacity={strokeOpacity * 1.5}
          />
          <Circle
            cx={width * 0.84}
            cy={height * (0.32 + v * 0.14)}
            r={2}
            fill={ink}
            fillOpacity={strokeOpacity * 1.3}
          />
          <Circle
            cx={width * 0.24}
            cy={height * 0.36}
            r={1.4}
            fill={ink}
            fillOpacity={strokeOpacity}
          />
          <Circle
            cx={width * 0.56}
            cy={height * 0.22}
            r={1.2}
            fill={ink}
            fillOpacity={strokeOpacity * 0.9}
          />
          <Circle
            cx={width * 0.92}
            cy={height * 0.72}
            r={1.4}
            fill={ink}
            fillOpacity={strokeOpacity}
          />
        </>
      ) : spec.motif === "horizon" ? (
        <>
          <Path
            d={`M 0 ${height} L 0 ${height * (0.64 - v * 0.08)} Q ${width * 0.34} ${height * (0.3 + v * 0.12)} ${width * 0.68} ${height * 0.58} T ${width} ${height * 0.48} L ${width} ${height} Z`}
            fill={ink}
            fillOpacity={fillOpacity}
          />
          <Path
            d={`M 0 ${height} L 0 ${height * 0.78} Q ${width * 0.46} ${height * (0.48 + v * 0.1)} ${width} ${height * 0.68} L ${width} ${height} Z`}
            fill={ink}
            fillOpacity={fillOpacity * 0.85}
          />
          <Circle
            cx={width * (0.72 + v * 0.1)}
            cy={height * 0.28}
            r={4.2}
            fill={ink}
            fillOpacity={strokeOpacity * 1.1}
          />
        </>
      ) : spec.motif === "lattice" ? (
        <>
          {[0.38, 0.5, 0.62, 0.74, 0.86, 0.96].map((cx, col) =>
            [0.24, 0.5, 0.76].map((cy, row) => (
              <Circle
                key={`${cx}-${cy}`}
                cx={width * cx}
                cy={height * cy}
                r={(col + row) % 3 === 0 ? 1.8 : 1.15}
                fill={ink}
                fillOpacity={strokeOpacity * (0.45 + cx * 0.75)}
              />
            )),
          )}
        </>
      ) : spec.motif === "ripples" ? (
        <>
          <Circle
            cx={width * (0.82 - v * 0.08)}
            cy={height * (0.36 + v * 0.14)}
            r={height * 0.26}
            fill="none"
            stroke={ink}
            strokeOpacity={strokeOpacity * 1.15}
            strokeWidth={1.25}
          />
          <Circle
            cx={width * (0.82 - v * 0.08)}
            cy={height * (0.36 + v * 0.14)}
            r={height * 0.52}
            fill="none"
            stroke={ink}
            strokeOpacity={strokeOpacity * 0.8}
            strokeWidth={1.15}
          />
          <Circle
            cx={width * (0.82 - v * 0.08)}
            cy={height * (0.36 + v * 0.14)}
            r={height * 0.82}
            fill="none"
            stroke={ink}
            strokeOpacity={strokeOpacity * 0.45}
            strokeWidth={1}
          />
        </>
      ) : (
        <>
          <Polygon
            points={`${width * (0.44 + v * 0.08)},0 ${width * (0.64 + v * 0.08)},0 ${width * (0.42 + v * 0.08)},${height} ${width * (0.24 + v * 0.08)},${height}`}
            fill={ink}
            fillOpacity={fillOpacity * 0.9}
          />
          <Polygon
            points={`${width * (0.68 + v * 0.06)},0 ${width * (0.82 + v * 0.06)},0 ${width * (0.6 + v * 0.06)},${height} ${width * (0.48 + v * 0.06)},${height}`}
            fill={ink}
            fillOpacity={fillOpacity * 1.15}
          />
          <Polygon
            points={`${width * (0.86 + v * 0.04)},0 ${width * (0.94 + v * 0.04)},0 ${width * (0.74 + v * 0.04)},${height} ${width * (0.66 + v * 0.04)},${height}`}
            fill={ink}
            fillOpacity={fillOpacity * 0.7}
          />
        </>
      )}
    </Svg>
  );
}

function ProjectGridTile(props: {
  readonly scope: HomeProjectScope;
  readonly pulse: ProjectPulse;
  readonly selected: boolean;
  readonly disabled: boolean;
  readonly width: number;
  readonly iconSize: number;
  readonly bannerHeight: number;
  readonly compact: boolean;
  readonly isDark: boolean;
  readonly onPress: () => void;
}) {
  const {
    scope,
    pulse,
    selected,
    disabled,
    width,
    iconSize,
    bannerHeight,
    compact,
    isDark,
    onPress,
  } = props;
  const reduced = useReducedMotion();
  const press = useSharedValue(0);
  const look = useProjectMarkLook(scope.representative);
  const fallbackProjects = groupIconFallbacks(scope.projects, scope.representative);
  const banner = projectBannerOf({ title: scope.title, look });
  const portraitSize = iconSize;
  const portraitOverlap = Math.round(portraitSize * 0.48);
  const ringThickness = compact ? 2.5 : PORTRAIT_RING;
  const ringOuter = portraitSize + ringThickness * 2;
  const moodColor = pulse.mood === null ? null : MOOD_COLOR[pulse.mood];
  const badgeSize = compact ? 22 : 24;
  const pinIconSize = compact ? 12 : 13;

  const cardMotion = useAnimatedStyle(() => {
    const p = press.get();
    return {
      transform: [{ scale: 1 - (1 - PRESS_SCALE) * p }],
    };
  });

  const pressVeil = useAnimatedStyle(() => ({
    opacity: press.get(),
  }));

  function handlePressIn() {
    if (disabled) return;
    press.set(reduced ? 1 : withTiming(1, PRESS_IN));
  }

  function handlePressOut() {
    press.set(reduced ? 0 : withTiming(0, PRESS_OUT));
  }

  function handlePress() {
    if (disabled) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
  }

  const labelParts = [
    scope.title,
    ...(scope.pinned ? ["Pinned"] : []),
    ...(pulse.activeLabel === null ? [] : [pulse.activeLabel]),
    ...(pulse.age === null ? [] : [pulse.age]),
  ];

  return (
    <Animated.View style={[{ width }, cardMotion]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={labelParts.join(", ")}
        accessibilityState={{ disabled, selected }}
        disabled={disabled}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        onPress={handlePress}
        className={
          selected
            ? "overflow-hidden border-foreground/30 bg-grouped-card"
            : "overflow-hidden border-foreground/10 bg-grouped-card"
        }
        style={{
          borderRadius: CARD_RADIUS,
          borderCurve: "continuous",
          borderWidth: selected ? 1.25 : StyleSheet.hairlineWidth,
          opacity: disabled ? 0.5 : 1,
        }}
      >
        {/* Full-bleed color-coded banner with deterministic motif */}
        <View style={{ height: bannerHeight, width, overflow: "hidden" }}>
          <BannerMotifArtwork spec={banner} width={width} height={bannerHeight} isDark={isDark} />

          {/* Top-right pin / selected badge */}
          {scope.pinned || selected ? (
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                top: compact ? 6 : 8,
                right: compact ? 6 : 8,
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
              }}
            >
              {selected ? (
                <View
                  style={{
                    width: badgeSize,
                    height: badgeSize,
                    borderRadius: badgeSize / 2,
                    backgroundColor: "rgba(0,0,0,0.3)",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <SymbolView
                    name="checkmark"
                    size={compact ? 11 : 12}
                    tintColor="#FFFFFF"
                    type="monochrome"
                  />
                </View>
              ) : null}
              {scope.pinned ? (
                <View
                  style={{
                    width: badgeSize,
                    height: badgeSize,
                    borderRadius: badgeSize / 2,
                    backgroundColor: "rgba(0,0,0,0.28)",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <SymbolView name="pin" size={pinIconSize} tintColor="#FFFFFF" type="monochrome" />
                </View>
              ) : null}
            </View>
          ) : null}
        </View>

        {/* Overlapping portrait row + clean left-aligned body */}
        <View style={{ paddingHorizontal: compact ? 10 : 12, paddingBottom: compact ? 10 : 12 }}>
          <View
            className="flex-row items-end justify-between"
            style={{ marginTop: -portraitOverlap }}
          >
            <View
              className="bg-grouped-card"
              style={{
                width: ringOuter,
                height: ringOuter,
                borderRadius: ringOuter * MARK_CORNER,
                borderCurve: "continuous",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ProjectMarkFrame
                look={look}
                project={scope.representative}
                size={portraitSize}
                fallbackProjects={fallbackProjects}
              />
            </View>

            {moodColor !== null ? (
              <View
                pointerEvents="none"
                style={{
                  marginBottom: 3,
                  marginRight: 1,
                  width: 14,
                  height: 14,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <View
                  style={{
                    position: "absolute",
                    width: 14,
                    height: 14,
                    borderRadius: 7,
                    backgroundColor: moodColor,
                    opacity: isDark ? 0.24 : 0.2,
                  }}
                />
                <View
                  style={{
                    width: 6.5,
                    height: 6.5,
                    borderRadius: 3.5,
                    backgroundColor: moodColor,
                  }}
                />
              </View>
            ) : null}
          </View>

          <AppText
            className={
              compact
                ? "mt-1.5 text-[13px] font-t3-bold leading-snug text-foreground"
                : "mt-2 text-[15px] font-t3-bold leading-snug text-foreground"
            }
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {scope.title}
          </AppText>

          <View
            className="mt-0.5 flex-row items-center justify-between gap-1"
            style={{ minHeight: 15 }}
          >
            {pulse.activeLabel !== null ? (
              <>
                <AppText
                  className={
                    compact
                      ? "shrink text-[11px] font-t3-medium leading-tight tabular-nums text-foreground-secondary"
                      : "shrink text-[12px] font-t3-medium leading-tight tabular-nums text-foreground-secondary"
                  }
                  numberOfLines={1}
                >
                  {pulse.activeLabel}
                </AppText>
                {pulse.age !== null ? (
                  <AppText
                    className={
                      compact
                        ? "shrink-0 text-[11px] leading-tight tabular-nums text-foreground-muted"
                        : "shrink-0 text-[12px] leading-tight tabular-nums text-foreground-muted"
                    }
                    numberOfLines={1}
                  >
                    {pulse.age}
                  </AppText>
                ) : null}
              </>
            ) : pulse.age !== null ? (
              <AppText
                className={
                  compact
                    ? "text-[11px] leading-tight tabular-nums text-foreground-muted"
                    : "text-[12px] leading-tight tabular-nums text-foreground-muted"
                }
                numberOfLines={1}
              >
                {pulse.age}
              </AppText>
            ) : null}
          </View>
        </View>

        <Animated.View
          pointerEvents="none"
          className="bg-foreground/6"
          style={[StyleSheet.absoluteFill, pressVeil]}
        />
      </Pressable>
    </Animated.View>
  );
}

export function ProjectGrid(props: {
  readonly scopes: ReadonlyArray<HomeProjectScope>;
  readonly disabled: boolean;
  readonly selectedProjectId: string | null;
  readonly selectedEnvironmentId: string | null;
  readonly pulseOf: (refs: ProjectRefs) => ProjectPulse;
  readonly onSelectScope: (scope: HomeProjectScope) => void;
  readonly animateEnter: boolean;
}) {
  const {
    scopes,
    disabled,
    selectedProjectId,
    selectedEnvironmentId,
    pulseOf,
    onSelectScope,
    animateEnter,
  } = props;
  const window = useWindowDimensions();
  const isDark = useThemeAppearance() !== "light";
  const reduced = useReducedMotion();
  const horizontalInset = Platform.OS === "android" ? 32 : 40;
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const width = measuredWidth > 0 ? measuredWidth : Math.max(0, window.width - horizontalInset);
  const metrics = projectGridMetrics(width);

  function handleLayout(event: LayoutChangeEvent) {
    const next = Math.floor(event.nativeEvent.layout.width);
    if (next > 0 && next !== measuredWidth) setMeasuredWidth(next);
  }

  return (
    <Animated.View
      entering={animateEnter && !reduced ? entering() : undefined}
      onLayout={handleLayout}
      className="w-full flex-row flex-wrap"
      style={{ gap: metrics.gap }}
    >
      {metrics.cardWidth > 0
        ? scopes.map((scope) => {
            const isSelected =
              selectedProjectId !== null &&
              selectedEnvironmentId !== null &&
              scope.projectRefs.some(
                (ref) =>
                  String(ref.projectId) === selectedProjectId &&
                  String(ref.environmentId) === selectedEnvironmentId,
              );
            return (
              <ProjectGridTile
                key={scope.key}
                scope={scope}
                pulse={pulseOf(scope.projectRefs)}
                selected={isSelected}
                disabled={disabled}
                width={metrics.cardWidth}
                iconSize={metrics.iconSize}
                bannerHeight={metrics.bannerHeight}
                compact={metrics.compact}
                isDark={isDark}
                onPress={() => onSelectScope(scope)}
              />
            );
          })
        : null}
    </Animated.View>
  );
}
