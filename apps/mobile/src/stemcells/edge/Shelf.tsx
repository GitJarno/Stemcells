// A shelf: items in a row the person swipes, cut by the edge that holds it (`reach.ts`). The
// first item rests on the margin and the one cut at the far edge says there's more, so it draws
// no bar and no fade.

import type { ReactNode } from "react";
import { ScrollView } from "react-native";

import { reaching } from "./reach";

export function Shelf(props: {
  /** The padding between the shelf and the edge that cuts it, or more where that edge clips. */
  readonly reach: number;
  readonly gap: number;
  /** A uniform item's width: a swipe comes to rest with an item on the margin. */
  readonly snap?: number;
  /** A row that fits rests on the trailing margin, as a sent message's pictures do. */
  readonly end?: boolean;
  readonly accessibilityLabel?: string;
  readonly children: ReactNode;
}) {
  const reach = reaching(props.reach);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      alwaysBounceHorizontal={reach.alwaysBounceHorizontal}
      accessibilityLabel={props.accessibilityLabel}
      style={reach.style}
      contentContainerStyle={[
        reach.contentContainerStyle,
        { gap: props.gap },
        props.end === true ? { flexGrow: 1, justifyContent: "flex-end" } : null,
      ]}
      {...(props.snap === undefined
        ? {}
        : { snapToInterval: props.snap + props.gap, decelerationRate: "fast" as const })}
    >
      {props.children}
    </ScrollView>
  );
}
