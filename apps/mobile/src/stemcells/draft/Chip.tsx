// A new chat's options under its headline. A choice (the machine, the checkout, the branch) is a
// field: a hairline, a shade above the ground, and iOS's pop-up mark after its value. An action
// (a casual chat) is a soft capsule on a line of its own, as the Mac's button.

import { createContext, type ReactNode, use } from "react";
import { Pressable, View } from "react-native";
import Animated from "react-native-reanimated";

import { AppText, SymbolView } from "../upstream/plans";
import { useStageParts } from "./stageParts";

/** Whether an upstream control is drawn as one of the hero's chips (`DraftOptions.tsx`). */
const InChips = createContext(false);

export const useInChips = () => use(InChips);

export function Chip(props: {
  readonly label: string;
  readonly icon?: Parameters<typeof SymbolView>[0]["name"];
  readonly renderIcon?: (size: number) => ReactNode;
  readonly suffix?: ReactNode;
  readonly tone?: "warning";
  /** Does something rather than choose a value: drawn as a capsule on its own line, no mark. */
  readonly action?: boolean;
  readonly disabled?: boolean;
  readonly onPress?: () => void;
  readonly accessibilityLabel?: string;
  readonly accessibilityHint?: string;
}) {
  const parts = useStageParts();
  const chooses = !props.action && props.onPress !== undefined;
  const chip = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel ?? props.label}
      accessibilityHint={props.accessibilityHint}
      accessibilityState={{ disabled: props.disabled }}
      disabled={props.disabled || !props.onPress}
      onPress={props.onPress}
      hitSlop={4}
      className={
        props.action
          ? "h-8 max-w-[260px] flex-row items-center gap-1.5 rounded-full bg-foreground/[0.07] px-3.5 active:opacity-60"
          : "mx-0.5 my-0.5 h-8 max-w-[240px] flex-row items-center gap-1.5 rounded-[10px] border border-foreground/10 bg-subtle pl-2.5 pr-2 active:opacity-60"
      }
      style={{ opacity: props.disabled ? 0.45 : 1 }}
    >
      {props.renderIcon ? (
        <View className="size-[14px] items-center justify-center">{props.renderIcon(13)}</View>
      ) : props.icon ? (
        <SymbolView
          name={props.icon}
          size={13}
          tintColorClassName={
            props.tone === "warning" ? "accent-warning-foreground" : "accent-icon-muted"
          }
          type="monochrome"
        />
      ) : null}
      <AppText
        className={
          props.tone === "warning"
            ? "shrink text-[13px] font-t3-medium text-warning-foreground"
            : "shrink text-[13px] font-t3-medium text-foreground-secondary"
        }
        numberOfLines={1}
      >
        {props.label}
      </AppText>
      {props.suffix}
      {chooses ? (
        <SymbolView
          // Android reads a choice by the caret its own menus use.
          name={{ ios: "chevron.up.chevron.down", android: "keyboard_arrow_down" }}
          size={9}
          tintColorClassName="accent-icon-muted"
          type="monochrome"
        />
      ) : null}
    </Pressable>
  );
  // A line of its own under the choices, wherever it falls among them; the stage fades it as the
  // keyboard comes, and measures the chips above it.
  return props.action ? (
    <Animated.View
      className="mt-2.5 w-full items-center"
      onLayout={(event) => parts?.placeCasual(event.nativeEvent.layout.y)}
      style={parts?.casual}
    >
      {chip}
    </Animated.View>
  ) : (
    chip
  );
}

/** The hero's chips, in rows that wrap round the middle. */
export function ChipRow(props: { readonly children: ReactNode }) {
  return (
    <InChips value>
      <View className="max-w-[560px] flex-row flex-wrap items-center justify-center gap-1">
        {props.children}
      </View>
    </InChips>
  );
}
