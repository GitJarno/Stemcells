// The stages on the iPhone Duo's one-bar foot (`footSearch.ts`): a glass capsule as tall as the
// search's button beside it, so the two read as one bar. Elsewhere the stages keep T3's own
// control (`StagePill.tsx`).

import { useState } from "react";
import { I18nManager, Pressable, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  withTiming,
} from "react-native-reanimated";

import { AppText } from "../upstream/cells";
import { GlassSurface } from "../upstream/footSearch";
import { SEARCH_BUTTON } from "./footSearch";

/** Between the glass's edge and the chosen stage's capsule. */
const INSET = 4;

export function StageGlass<Stage extends string>(props: {
  readonly options: ReadonlyArray<{
    readonly value: Stage;
    readonly label: string;
    readonly accessibilityLabel: string;
  }>;
  readonly selected: Stage;
  readonly onSelect: (stage: Stage) => void;
}) {
  const [width, setWidth] = useState(0);
  const still = useReducedMotion();
  const at = props.options.findIndex((option) => option.value === props.selected);
  const segment =
    props.options.length === 0 ? 0 : Math.max(0, width - 2 * INSET) / props.options.length;
  const direction = I18nManager.isRTL ? -1 : 1;
  // The index glides, not the offset, so a resize moves the capsule without sliding it.
  const place = useDerivedValue(() => withTiming(at, { duration: still ? 0 : 160 }));
  const chosen = useAnimatedStyle(() => ({
    width: segment,
    transform: [{ translateX: place.get() * segment * direction }],
  }));
  return (
    <GlassSurface className="rounded-full" style={{ height: SEARCH_BUTTON }}>
      <View
        className="flex-1 flex-row"
        style={{ padding: INSET }}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        {at >= 0 && width > 0 ? (
          <Animated.View
            pointerEvents="none"
            className="absolute rounded-full bg-foreground/15"
            style={[{ top: INSET, bottom: INSET, start: INSET }, chosen]}
          />
        ) : null}
        {props.options.map((option) => {
          const selected = option.value === props.selected;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="tab"
              accessibilityLabel={option.accessibilityLabel}
              accessibilityState={{ selected }}
              onPress={() => props.onSelect(option.value)}
              className="flex-1 items-center justify-center rounded-full px-2 active:opacity-70"
            >
              <AppText
                textRole="footnote"
                numberOfLines={1}
                className={
                  selected ? "font-t3-bold text-foreground" : "font-t3-medium text-foreground-muted"
                }
              >
                {option.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </GlassSurface>
  );
}
