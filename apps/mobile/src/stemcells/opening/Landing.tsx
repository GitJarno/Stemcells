// The header's wordmark as the opening's landing: hidden while the opening's word stands for it
// or flies to it, and measured in the window for the flight. It shows the frame the word lands.
import { type ReactNode, useLayoutEffect, useRef } from "react";
import { View, type ViewInstance } from "react-native";

import { opening, type Rect, useWordmarkShown } from "./state";

export function OpeningLanding(props: { readonly children: ReactNode }) {
  const ref = useRef<ViewInstance>(null);
  const shown = useWordmarkShown();
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- tells the opening, outside React, where its word can land while this wordmark is mounted
  useLayoutEffect(
    () =>
      opening.land({
        measure: () =>
          new Promise<Rect | null>((resolve) => {
            const node = ref.current;
            if (node === null) return resolve(null);
            node.measureInWindow((x, y, width, height) => resolve({ x, y, width, height }));
          }),
      }),
    [],
  );
  return (
    <View ref={ref} collapsable={false} style={shown ? undefined : { opacity: 0 }}>
      {props.children}
    </View>
  );
}
