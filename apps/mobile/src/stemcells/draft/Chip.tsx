// A new chat's options as quiet chips under its headline: the machine, the checkout, the branch, a
// casual chat. One look for all of them: a hairline, a shade above the ground, the icon and the
// words muted, no chevron.

import { createContext, type ReactNode, use } from "react";
import { Pressable, View } from "react-native";

import { AppText, SymbolView } from "../upstream/plans";

/** Whether an upstream control is drawn as one of the hero's chips (`DraftOptions.tsx`). */
const InChips = createContext(false);

export const useInChips = () => use(InChips);

export function Chip(props: {
  readonly label: string;
  readonly icon?: Parameters<typeof SymbolView>[0]["name"];
  readonly renderIcon?: (size: number) => ReactNode;
  readonly suffix?: ReactNode;
  readonly tone?: "warning";
  readonly disabled?: boolean;
  readonly onPress?: () => void;
  readonly accessibilityLabel?: string;
  readonly accessibilityHint?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel ?? props.label}
      accessibilityHint={props.accessibilityHint}
      accessibilityState={{ disabled: props.disabled }}
      disabled={props.disabled || !props.onPress}
      onPress={props.onPress}
      hitSlop={4}
      className="mx-0.5 my-0.5 h-8 max-w-[240px] flex-row items-center gap-1.5 rounded-[10px] border border-foreground/10 bg-subtle px-2.5 active:opacity-60"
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
    </Pressable>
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
