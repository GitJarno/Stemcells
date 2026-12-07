// Interactive crop overlay with dimmed outer mask, rule-of-thirds guides, draggable interior,
// and generous L-shaped corner handles modeled on iOS Photos & Screenshot Markup.

import { useEffectEvent, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { runOnJS } from "react-native-reanimated";

import { type CropHandle, type CropRect, dragCropHandle, type Rect } from "./geometry";

const HANDLE_HIT = 40;
const CORNER_LENGTH = 22;
const CORNER_THICKNESS = 3.5;

export function CropOverlay(props: {
  readonly fitted: Rect;
  readonly crop: CropRect;
  readonly onChange: (next: CropRect) => void;
}) {
  const { fitted, crop, onChange } = props;
  const dragOrigin = useRef<CropRect>(crop);

  const beginDrag = useEffectEvent(() => {
    dragOrigin.current = crop;
  });

  const updateDrag = useEffectEvent((handle: CropHandle, tx: number, ty: number) => {
    if (fitted.width <= 0 || fitted.height <= 0) return;
    onChange(dragCropHandle(dragOrigin.current, handle, tx / fitted.width, ty / fitted.height));
  });

  // Built once so Gesture Handler keeps stable native recognizers across crop updates.
  const [gestures] = useState(() => {
    const build = (handle: CropHandle) =>
      Gesture.Pan()
        .minDistance(0)
        .onStart(() => {
          runOnJS(beginDrag)();
        })
        .onUpdate((event) => {
          runOnJS(updateDrag)(handle, event.translationX, event.translationY);
        });
    return {
      move: build("move"),
      tl: build("tl"),
      tr: build("tr"),
      bl: build("bl"),
      br: build("br"),
    };
  });

  const left = crop.x * fitted.width;
  const top = crop.y * fitted.height;
  const width = crop.width * fitted.width;
  const height = crop.height * fitted.height;
  const rightMask = Math.max(0, fitted.width - left - width);
  const bottomMask = Math.max(0, fitted.height - top - height);

  return (
    <View
      style={{
        position: "absolute",
        left: fitted.x,
        top: fitted.y,
        width: fitted.width,
        height: fitted.height,
      }}
    >
      {/* Dimmed regions outside the active crop frame. */}
      <View
        pointerEvents="none"
        style={[styles.mask, { left: 0, top: 0, right: 0, height: top }]}
      />
      <View
        pointerEvents="none"
        style={[styles.mask, { left: 0, top: top + height, right: 0, height: bottomMask }]}
      />
      <View pointerEvents="none" style={[styles.mask, { left: 0, top, width: left, height }]} />
      <View
        pointerEvents="none"
        style={[styles.mask, { left: left + width, top, width: rightMask, height }]}
      />

      {/* Active crop frame + rule-of-thirds grid + interior move gesture. */}
      <GestureDetector gesture={gestures.move}>
        <View style={[styles.frame, { left, top, width, height }]}>
          <View pointerEvents="none" style={[styles.gridLineV, { left: "33.33%" }]} />
          <View pointerEvents="none" style={[styles.gridLineV, { left: "66.66%" }]} />
          <View pointerEvents="none" style={[styles.gridLineH, { top: "33.33%" }]} />
          <View pointerEvents="none" style={[styles.gridLineH, { top: "66.66%" }]} />
        </View>
      </GestureDetector>

      {/* Four corner handles with generous touch targets. */}
      <CornerHandle gesture={gestures.tl} x={left} y={top} horizontal="right" vertical="bottom" />
      <CornerHandle
        gesture={gestures.tr}
        x={left + width}
        y={top}
        horizontal="left"
        vertical="bottom"
      />
      <CornerHandle
        gesture={gestures.bl}
        x={left}
        y={top + height}
        horizontal="right"
        vertical="top"
      />
      <CornerHandle
        gesture={gestures.br}
        x={left + width}
        y={top + height}
        horizontal="left"
        vertical="top"
      />
    </View>
  );
}

function CornerHandle(props: {
  readonly gesture: ReturnType<typeof Gesture.Pan>;
  readonly x: number;
  readonly y: number;
  readonly horizontal: "left" | "right";
  readonly vertical: "top" | "bottom";
}) {
  const half = HANDLE_HIT / 2;
  return (
    <GestureDetector gesture={props.gesture}>
      <View
        style={{
          position: "absolute",
          left: props.x - half,
          top: props.y - half,
          width: HANDLE_HIT,
          height: HANDLE_HIT,
        }}
      >
        <View
          pointerEvents="none"
          style={[
            styles.cornerArm,
            {
              width: CORNER_LENGTH,
              height: CORNER_THICKNESS,
              left: props.horizontal === "right" ? half - 1 : half - CORNER_LENGTH + 1,
              top: props.vertical === "bottom" ? half - 1 : half - CORNER_THICKNESS + 1,
            },
          ]}
        />
        <View
          pointerEvents="none"
          style={[
            styles.cornerArm,
            {
              width: CORNER_THICKNESS,
              height: CORNER_LENGTH,
              left: props.horizontal === "right" ? half - 1 : half - CORNER_THICKNESS + 1,
              top: props.vertical === "bottom" ? half - 1 : half - CORNER_LENGTH + 1,
            },
          ]}
        />
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  mask: {
    position: "absolute",
    backgroundColor: "rgba(0, 0, 0, 0.58)",
  },
  frame: {
    position: "absolute",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.9)",
  },
  gridLineV: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(255, 255, 255, 0.32)",
  },
  gridLineH: {
    position: "absolute",
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(255, 255, 255, 0.32)",
  },
  cornerArm: {
    position: "absolute",
    backgroundColor: "#FFFFFF",
    borderRadius: 1.5,
  },
});
