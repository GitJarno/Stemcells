// Top-right segmented icon switcher for toggling the project picker between grid (default) and
// list views. On iOS `projectViewToggleElement` returns `Toolbar.Custom` directly — required by
// `NativeHeaderToolbar`, which inspects direct children by component type — keeping the toggle in
// the horizontal top bar inside native glass on every device including the Duo.

import * as Haptics from "expo-haptics";
import { type ReactElement, useEffect } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { SymbolView, Toolbar } from "../upstream/projectPicker";
import type { ProjectPickerViewMode } from "./pickerLayout";

const SEGMENT_WIDTH = 32;
const SEGMENT_HEIGHT = 28;
const INSET = 2;
const SLIDE = { duration: 180, easing: Easing.out(Easing.cubic) };

const LIST_ICON =
  Platform.OS === "ios"
    ? ({ ios: "list.bullet", android: "public" } as const)
    : ("line.3.horizontal" as const);

export function ProjectViewTogglePill(props: {
  readonly mode: ProjectPickerViewMode;
  readonly onChange: (next: ProjectPickerViewMode) => void;
  readonly standalone: boolean;
}) {
  const { mode, onChange, standalone } = props;
  const reduced = useReducedMotion();
  const offset = useSharedValue(mode === "list" ? SEGMENT_WIDTH : 0);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- glides the active capsule thumb between Grid and List on the UI thread when the view mode changes
  useEffect(() => {
    const target = mode === "list" ? SEGMENT_WIDTH : 0;
    offset.set(reduced ? target : withTiming(target, SLIDE));
  }, [mode, offset, reduced]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: offset.get() }],
  }));

  function pick(next: ProjectPickerViewMode) {
    if (next === mode) return;
    void Haptics.selectionAsync();
    onChange(next);
  }

  return (
    <View
      className={
        standalone
          ? "flex-row items-center rounded-full border border-border-subtle bg-grouped-card"
          : "flex-row items-center rounded-full"
      }
      style={{
        padding: INSET,
        width: SEGMENT_WIDTH * 2 + INSET * 2,
        height: SEGMENT_HEIGHT + INSET * 2,
        ...(standalone ? { marginRight: 4 } : {}),
      }}
    >
      <Animated.View
        pointerEvents="none"
        className="rounded-full bg-foreground/14"
        style={[
          {
            position: "absolute",
            top: INSET,
            left: INSET,
            width: SEGMENT_WIDTH,
            height: SEGMENT_HEIGHT,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: "rgba(255,255,255,0.08)",
          },
          thumbStyle,
        ]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Grid view"
        accessibilityState={{ selected: mode === "grid" }}
        onPress={() => pick("grid")}
        hitSlop={4}
        style={{
          width: SEGMENT_WIDTH,
          height: SEGMENT_HEIGHT,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <SymbolView
          name="square.grid.2x2"
          size={15}
          tintColorClassName={mode === "grid" ? "accent-foreground" : "accent-icon-muted"}
          type="monochrome"
        />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="List view"
        accessibilityState={{ selected: mode === "list" }}
        onPress={() => pick("list")}
        hitSlop={4}
        style={{
          width: SEGMENT_WIDTH,
          height: SEGMENT_HEIGHT,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <SymbolView
          name={LIST_ICON}
          size={15}
          tintColorClassName={mode === "list" ? "accent-foreground" : "accent-icon-muted"}
          type="monochrome"
        />
      </Pressable>
    </View>
  );
}

/** Direct toolbar element for `AppBar`'s `trailing` slot (must be `Toolbar.Custom` on iOS). */
export function projectViewToggleElement(props: {
  readonly mode: ProjectPickerViewMode;
  readonly onChange: (next: ProjectPickerViewMode) => void;
}): ReactElement {
  if (Platform.OS === "ios") {
    return (
      <Toolbar.Custom key="project-view-toggle">
        <ProjectViewTogglePill mode={props.mode} onChange={props.onChange} standalone={false} />
      </Toolbar.Custom>
    );
  }
  return <ProjectViewTogglePill mode={props.mode} onChange={props.onChange} standalone />;
}
