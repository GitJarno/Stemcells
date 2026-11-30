// A chat picture keeps one box from its first frame (`kit.ts`, the `ThreadMarkdownImage.tsx` seam):
// a reply's words set `frame` (`substitutes/react-native-enriched-markdown.tsx`); any other picture
// in a chat is a tool's, a `tile`. The box holds while the URL comes and the picture loads; the
// picture fades in inside it, and one in the cache shows at once.
import { Image, type ImageProps } from "expo-image";
import { createContext, type ReactElement, use } from "react";
import type { ViewStyle } from "react-native";

import { LIST_MOTION } from "../line/kit";
import { STILL_BOX, type StillBoxKind } from "./kit";

const StillBoxScope = createContext<StillBoxKind>("tile");

type Fit = "scale-down" | "cover";

const BOX: Record<StillBoxKind, { readonly frame: ViewStyle; readonly fit: Fit }> = {
  frame: {
    frame: {
      width: "100%",
      maxWidth: STILL_BOX.frame.maxWidth,
      aspectRatio: STILL_BOX.frame.aspectRatio,
    },
    fit: "scale-down",
  },
  tile: {
    frame: { width: "100%", maxWidth: STILL_BOX.tile.size, aspectRatio: 1 },
    fit: "cover",
  },
};

/** The box a picture here keeps, and how its picture fills it. */
export function useStillBox() {
  return BOX[use(StillBoxScope)];
}

/** A markdown view's picture renderer whose pictures take a reply's frame. */
export function inReplyFrame<Block>(
  render: (block: Block) => ReactElement | undefined,
): (block: Block) => ReactElement | undefined {
  return (block) => {
    const element = render(block);
    return element === undefined ? undefined : (
      <StillBoxScope value="frame">{element}</StillBoxScope>
    );
  };
}

const FADE_IN: ImageProps["transition"] = {
  duration: LIST_MOTION.enter.duration,
  timing: "ease-out", // `LIST_MOTION.enter`'s curve
  effect: "cross-dissolve",
  skipOnCacheHit: "all",
};

export function StillImage(props: {
  readonly uri: string;
  readonly cacheKey: string | undefined;
  readonly fit: Fit;
  readonly onError: () => void;
}) {
  return (
    <Image
      source={{ uri: props.uri, cacheKey: props.cacheKey }}
      contentFit={props.fit}
      cachePolicy="memory-disk"
      accessible={false}
      transition={FADE_IN}
      onError={props.onError}
      style={{ width: "100%", height: "100%" }}
    />
  );
}
