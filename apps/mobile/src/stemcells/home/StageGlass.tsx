// The stages on the iPhone Duo's one-bar foot (`footSearch.ts`): a glass capsule as tall as the
// search's button beside it, so the two read as one bar. Elsewhere the stages keep T3's own
// control (`StagePill.tsx`). Where a word would truncate in the narrow column, every stage reads
// its icon and count instead, as the Mac's do (`stageForm`).

import { type ComponentProps, useState } from "react";
import { I18nManager, Pressable, useWindowDimensions, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  withTiming,
} from "react-native-reanimated";

import { StageGlyph, type StageGlyphName } from "../brand/StageGlyph";
import { AppText, SymbolView } from "../upstream/cells";
import { GlassSurface } from "../upstream/footSearch";
import { stageForm } from "../line/kit";
import { STATUS_SYMBOL } from "../line/StatusSymbol";
import { SEARCH_BUTTON } from "./footSearch";

/** Between the glass's edge and the chosen stage's capsule. */
const INSET = 4;
/** Between a segment's edge and its words. */
const PAD = 8;
const ICON = 14;

type StageMark =
  | { readonly symbol: ComponentProps<typeof SymbolView>["name"]; readonly tint: string }
  | { readonly glyph: StageGlyphName; readonly tint: string };

/** The person's turn, a bolt and the night: Input's mark is its rows' own, the others the web's. */
const STAGE_MARKS: Readonly<Partial<Record<string, StageMark>>> = {
  needs: { symbol: STATUS_SYMBOL.input.name, tint: "accent-stage-input" },
  awake: { glyph: "active", tint: "accent-stage-working" },
  asleep: { glyph: "settled", tint: "accent-foreground-muted" },
};

export function StageGlass<Stage extends string>(props: {
  readonly options: ReadonlyArray<{
    readonly value: Stage;
    /** Its word, with its count once it has one. */
    readonly label: string;
    readonly count: number;
    readonly accessibilityLabel: string;
  }>;
  readonly selected: Stage;
  readonly onSelect: (stage: Stage) => void;
}) {
  const [width, setWidth] = useState(0);
  // The icon grows with the system's text size, as its count does.
  const icon = Math.round(ICON * useWindowDimensions().fontScale);
  // Each stage's words as drawn at their widest, chosen: what the form compares with its room.
  const [needs, setNeeds] = useState<ReadonlyArray<number>>([]);
  const still = useReducedMotion();
  const at = props.options.findIndex((option) => option.value === props.selected);
  const segment =
    props.options.length === 0 ? 0 : Math.max(0, width - 2 * INSET) / props.options.length;
  const form =
    width > 0 ? stageForm(needs.map((need) => ({ need, room: segment - 2 * PAD }))) : "words";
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
        {/* Unseen, beside a row, so each measures its words whole however narrow the bar. */}
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ position: "absolute", flexDirection: "row", opacity: 0 }}
        >
          {props.options.map((option, index) => (
            <AppText
              key={option.value}
              textRole="footnote"
              numberOfLines={1}
              className="font-t3-bold"
              onLayout={(event) => {
                const need = event.nativeEvent.layout.width;
                setNeeds((was) => {
                  if (was[index] === need) return was;
                  const next = [...was];
                  next[index] = need;
                  return next;
                });
              }}
            >
              {option.label}
            </AppText>
          ))}
        </View>
        {at >= 0 && width > 0 ? (
          <Animated.View
            pointerEvents="none"
            className="absolute rounded-full bg-foreground/15"
            style={[{ top: INSET, bottom: INSET, start: INSET }, chosen]}
          />
        ) : null}
        {props.options.map((option) => {
          const selected = option.value === props.selected;
          const mark = STAGE_MARKS[option.value];
          const ink = selected
            ? "shrink font-t3-bold text-foreground"
            : "shrink font-t3-medium text-foreground-muted";
          return (
            <Pressable
              key={option.value}
              accessibilityRole="tab"
              accessibilityLabel={option.accessibilityLabel}
              accessibilityState={{ selected }}
              onPress={() => props.onSelect(option.value)}
              className="flex-1 flex-row items-center justify-center gap-1 rounded-full active:opacity-70"
              style={{ paddingHorizontal: PAD }}
            >
              {form !== "icons" || mark === undefined ? null : "glyph" in mark ? (
                <StageGlyph glyph={mark.glyph} size={icon} colorClassName={mark.tint} />
              ) : (
                <SymbolView name={mark.symbol} size={icon} tintColorClassName={mark.tint} />
              )}
              <AppText textRole="footnote" numberOfLines={1} className={ink}>
                {form === "icons" ? option.count : option.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </GlassSurface>
  );
}
