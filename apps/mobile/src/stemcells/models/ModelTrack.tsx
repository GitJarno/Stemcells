// An agent's track in the phone's pick, as the Mac's (`apps/web/…/PickTrack.tsx`): T3's segmented
// control, its families in equal segments. When their whole names don't all fit, it folds
// (`foldLine`): as many as fit, the lit one among them, and a round "+N" beside the track whose
// menu holds the rest by their whole names.
import { useState } from "react";
import { Platform, View } from "react-native";

import {
  AppText,
  Menu,
  SegmentedControl,
  segmentedControlColors,
  useControlTheme,
} from "../upstream/modelPick";
import { foldLine } from "./kit";

interface TrackOption {
  readonly value: string;
  readonly label: string;
  readonly accessibilityLabel: string;
}

/** A name's room in a segment past its own width: the control's insets on either side. */
const SEGMENT_PAD = 24;
/** T3's segmented control's height; the "+N" is a circle of it. */
const HEIGHT = 36;
const GAP = 6;

export function ModelTrack(props: {
  readonly options: readonly TrackOption[];
  readonly selected: string;
  readonly onSelect: (value: string) => void;
  /** Over the menu of the families folded away: the agent's name. */
  readonly title: string;
}) {
  const { options } = props;
  const { colors, colorScheme, themeId } = useControlTheme();
  const { trackColor, mutedColor } = segmentedControlColors(
    colors,
    colorScheme,
    undefined,
    Platform.OS,
    themeId,
  );
  const [width, setWidth] = useState(0);
  const [words, setWords] = useState<Readonly<Record<string, number>>>({});
  const measured = width > 0 && options.every((option) => words[option.label] !== undefined);
  const { shown, rest } = measured
    ? foldLine(
        options,
        options.findIndex((option) => option.value === props.selected),
        (some, folded) => {
          const share = (width - (folded ? HEIGHT + GAP : 0)) / some.length;
          return some.every((option) => (words[option.label] ?? 0) + SEGMENT_PAD <= share);
        },
      )
    : { shown: options, rest: [] };

  return (
    <View
      className="flex-1 flex-row"
      style={{ gap: GAP }}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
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
      <View className="flex-1">
        <SegmentedControl<string>
          options={shown}
          selected={props.selected}
          onSelect={props.onSelect}
        />
      </View>
      {rest.length > 0 ? (
        <Menu
          title={props.title}
          actions={rest.map((option) => ({ id: option.value, title: option.label }))}
          onPressAction={({ nativeEvent }) => props.onSelect(nativeEvent.event)}
          accessible
          accessibilityRole="button"
          accessibilityLabel={`${rest.length} more models`}
        >
          <View
            className="items-center justify-center rounded-full"
            style={{ width: HEIGHT, height: HEIGHT, backgroundColor: trackColor }}
          >
            <AppText textRole="footnote" className="font-t3-medium" style={{ color: mutedColor }}>
              +{rest.length}
            </AppText>
          </View>
        </Menu>
      ) : null}
    </View>
  );
}
