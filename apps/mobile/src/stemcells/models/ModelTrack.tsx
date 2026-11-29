// An agent's track in the phone's pick, as the Mac's (`apps/web/…/PickTrack.tsx`): its families
// share T3's segmented control while every name fits whole; past that it scrolls sideways, each
// name at its own width, out to the sheet's edge so it reads as more that way, the lit one
// scrolled into view on open.
import { useRef, useState } from "react";
import { Platform, Pressable, ScrollView, type ScrollViewInstance, View } from "react-native";

import {
  AppText,
  SegmentedControl,
  segmentedControlColors,
  useControlTheme,
} from "../upstream/modelPick";

interface TrackOption {
  readonly value: string;
  readonly label: string;
  readonly accessibilityLabel: string;
}

/** A name's room in a segment past its own width: the control's insets on either side. */
const SEGMENT_PAD = 24;
const HEIGHT = 36;

export function ModelTrack(props: {
  readonly options: readonly TrackOption[];
  readonly selected: string;
  readonly onSelect: (value: string) => void;
  /** How far the sheet's edge lies past the track's end. */
  readonly bleed: number;
}) {
  const { options } = props;
  const [width, setWidth] = useState(0);
  const [words, setWords] = useState<Readonly<Record<string, number>>>({});
  const measured = options.every((option) => words[option.label] !== undefined);
  const widest = Math.max(0, ...options.map((option) => words[option.label] ?? 0));
  const scroll = measured && width > 0 && widest + SEGMENT_PAD > width / options.length;

  return (
    <View className="flex-1" onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {/* Each name at its own width, unseen, in the weight a lit one takes. */}
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ position: "absolute", top: 0, left: 0, opacity: 0, alignItems: "flex-start" }}
      >
        {options.map((option) => (
          <AppText
            key={option.value}
            textRole="footnote"
            className="font-t3-bold"
            numberOfLines={1}
            onLayout={(event) => {
              const measuredWidth = Math.ceil(event.nativeEvent.layout.width);
              setWords((known) =>
                known[option.label] === measuredWidth
                  ? known
                  : { ...known, [option.label]: measuredWidth },
              );
            }}
          >
            {option.label}
          </AppText>
        ))}
      </View>
      {scroll ? (
        <ScrollingTrack {...props} />
      ) : (
        <SegmentedControl<string>
          options={options}
          selected={props.selected}
          onSelect={props.onSelect}
        />
      )}
    </View>
  );
}

/** The names past what the track holds, at their own widths, drawn as T3's flat control draws. */
function ScrollingTrack(props: {
  readonly options: readonly TrackOption[];
  readonly selected: string;
  readonly onSelect: (value: string) => void;
  readonly bleed: number;
}) {
  const { colors, colorScheme, themeId } = useControlTheme();
  const { trackColor, selectedColor, selectedTextColor, mutedColor } = segmentedControlColors(
    colors,
    colorScheme,
    undefined,
    Platform.OS,
    themeId,
  );
  const scrollRef = useRef<ScrollViewInstance>(null);
  const sizes = useRef({ view: 0, content: 0, lit: null as { x: number; width: number } | null });
  const done = useRef(false);
  const bringLitIntoView = () => {
    const { view, content, lit } = sizes.current;
    if (done.current || view === 0 || content === 0 || lit === null) return;
    done.current = true;
    const x = Math.min(Math.max(0, lit.x + lit.width / 2 - view / 2), Math.max(0, content - view));
    scrollRef.current?.scrollTo({ x, animated: false });
  };

  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      bounces={false}
      showsHorizontalScrollIndicator={false}
      style={{ marginRight: -props.bleed }}
      contentContainerStyle={{ paddingRight: props.bleed }}
      onLayout={(event) => {
        sizes.current.view = event.nativeEvent.layout.width;
        bringLitIntoView();
      }}
      onContentSizeChange={(contentWidth) => {
        sizes.current.content = contentWidth;
        bringLitIntoView();
      }}
    >
      <View
        className="flex-row rounded-full p-[3px]"
        style={{ minHeight: HEIGHT, backgroundColor: trackColor }}
      >
        {props.options.map((option) => {
          const selected = option.value === props.selected;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityLabel={option.accessibilityLabel}
              accessibilityState={{ selected }}
              onPress={() => props.onSelect(option.value)}
              onLayout={
                selected
                  ? (event) => {
                      sizes.current.lit = {
                        x: event.nativeEvent.layout.x,
                        width: event.nativeEvent.layout.width,
                      };
                      bringLitIntoView();
                    }
                  : undefined
              }
              className="items-center justify-center rounded-full px-3 active:opacity-70"
              style={{
                minHeight: HEIGHT - 6,
                backgroundColor: selected ? selectedColor : undefined,
              }}
            >
              <AppText
                textRole="footnote"
                numberOfLines={1}
                className={selected ? "font-t3-bold" : "font-t3-medium"}
                style={{ color: selected ? selectedTextColor : mutedColor }}
              >
                {option.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}
