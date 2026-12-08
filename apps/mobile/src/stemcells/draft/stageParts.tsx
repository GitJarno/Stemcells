// The stage's parts that move on their own as the keyboard comes (`DraftStage.tsx`): the question,
// the chips and the casual chat. The stage hands each its motion, and each tells it its place.

import { createContext, type ReactNode, use } from "react";
import type { ViewStyle } from "react-native";
import Animated, { type useAnimatedStyle } from "react-native-reanimated";

type Motion = ReturnType<typeof useAnimatedStyle<ViewStyle>>;

export interface StageParts {
  readonly headline: Motion;
  readonly chips: Motion;
  readonly casual: Motion;
  readonly project: Motion;
  /** Whether the keyboard is up: the project's line can be pressed. */
  readonly typing: boolean;
  /** The chips' top in the headline and options, and their height with any casual chat. */
  readonly placeChips: (at: number, height: number) => void;
  /** The casual chat's top in the chips, or null once it isn't there. */
  readonly placeCasual: (at: number | null) => void;
  /** The project's line over the chips, its height. */
  readonly placeProject: (height: number) => void;
}

export const StagePartsContext = createContext<StageParts | null>(null);

export const useStageParts = () => use(StagePartsContext);

/** The question over a new chat: it fades as the keyboard rises, and comes back as it goes. */
export function DraftHeadline(props: {
  readonly className?: string;
  readonly children: ReactNode;
}) {
  const parts = useStageParts();
  return (
    <Animated.View className={props.className} style={parts?.headline}>
      {props.children}
    </Animated.View>
  );
}
