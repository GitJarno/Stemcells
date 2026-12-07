// Zoomable, pannable SVG drawing surface for the photo markup studio.
// One finger draws immediately (zero extra tap); two fingers pinch-zoom and pan; the live <Svg>
// holds both the normalized photo and every vector annotation so export is WYSIWYG.

import * as Haptics from "expo-haptics";
import { Image as ExpoImage } from "expo-image";
import { type RefObject, useEffect, useEffectEvent, useRef, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import Svg, {
  Ellipse,
  G,
  Image as SvgImage,
  Path,
  Rect as SvgRect,
  Text as SvgText,
} from "react-native-svg";

import { AppText } from "../../upstream/attach";
import { CropOverlay } from "./CropOverlay";
import {
  arrowPaths,
  type CanvasTransform,
  type CropRect,
  ellipseOf,
  eraseAtPoint,
  fitImageInBox,
  hitTestItem,
  IDENTITY_TRANSFORM,
  rectOf,
  screenToImagePoint,
  shouldAppendPoint,
  smoothPath,
  textCalloutBounds,
} from "./geometry";
import type { SvgExportHandle } from "./imageOps";
import {
  fontSizeFor,
  inkForColor,
  type MarkupItem,
  type MarkupSize,
  type MarkupTool,
  type Point,
  strokeWidthFor,
} from "./model";

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const SPRING_CONFIG = { damping: 24, stiffness: 260 };

let nextItemSeq = 1;
const makeItemId = () => `mk-${Date.now()}-${nextItemSeq++}`;

export function MarkupCanvas(props: {
  readonly svgRef: RefObject<SvgExportHandle | null>;
  readonly uri: string;
  readonly width: number;
  readonly height: number;
  readonly items: readonly MarkupItem[];
  readonly tool: MarkupTool;
  readonly color: string;
  readonly size: MarkupSize;
  readonly cropping: boolean;
  readonly crop: CropRect;
  readonly onCropChange: (next: CropRect) => void;
  readonly onCommitItems: (next: readonly MarkupItem[]) => void;
  readonly onSvgReady: () => void;
}) {
  const {
    svgRef,
    uri,
    width,
    height,
    items,
    tool,
    color,
    size,
    cropping,
    crop,
    onCropChange,
    onCommitItems,
    onSvgReady,
  } = props;

  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [transform, setTransform] = useState<CanvasTransform>(IDENTITY_TRANSFORM);
  const [draft, setDraft] = useState<MarkupItem | null>(null);
  const [liveErased, setLiveErased] = useState<readonly MarkupItem[] | null>(null);
  const [textEditor, setTextEditor] = useState<{
    readonly position: Point;
    readonly value: string;
  } | null>(null);

  const scale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedScale = useSharedValue(1);
  const savedTx = useSharedValue(0);
  const savedTy = useSharedValue(0);
  const gesturesActive = useSharedValue(true);
  const viewportBox = useSharedValue({ width: 0, height: 0 });

  const activeDraftRef = useRef<MarkupItem | null>(null);
  const dragTextIdRef = useRef<string | null>(null);
  const dragTextStartRef = useRef<{ readonly itemPos: Point; readonly touchPos: Point } | null>(
    null,
  );
  const eraseWorkingRef = useRef<readonly MarkupItem[] | null>(null);
  const eraseChangedRef = useRef(false);

  const canDraw = !cropping && textEditor === null;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Mirror draw-lock and viewport bounds onto shared values read on the UI thread.
  useEffect(() => {
    gesturesActive.set(canDraw);
    viewportBox.set(viewport);
  }, [canDraw, viewport, gesturesActive, viewportBox]);

  const fitted = fitImageInBox(width, height, viewport.width, viewport.height);
  const shownItems = liveErased ?? items;
  const shortSide = Math.max(1, Math.min(width, height));
  const hitRadius = Math.max(16, shortSide * 0.032) / Math.max(1, transform.scale);

  const syncTransform = useEffectEvent((nextScale: number, nextTx: number, nextTy: number) => {
    setTransform({ scale: nextScale, translateX: nextTx, translateY: nextTy });
  });

  const resetZoom = () => {
    scale.set(withSpring(1, SPRING_CONFIG));
    translateX.set(withSpring(0, SPRING_CONFIG));
    translateY.set(withSpring(0, SPRING_CONFIG));
    savedScale.set(1);
    savedTx.set(0);
    savedTy.set(0);
    setTransform(IDENTITY_TRANSFORM);
  };

  const toImagePoint = (x: number, y: number): Point =>
    screenToImagePoint({ x, y }, viewport, fitted, { width, height }, transform);

  const handleDrawStart = useEffectEvent((x: number, y: number) => {
    if (cropping || textEditor !== null || fitted.width <= 0) return;
    const pt = toImagePoint(x, y);

    if (tool === "eraser") {
      eraseWorkingRef.current = items;
      eraseChangedRef.current = false;
      const after = eraseAtPoint(items, pt, hitRadius);
      if (after !== items) {
        eraseWorkingRef.current = after;
        eraseChangedRef.current = true;
        setLiveErased(after);
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
      return;
    }

    if (tool === "text") {
      // Drag an existing text callout when touching one; otherwise a tap opens the label editor.
      const existing = [...items]
        .reverse()
        .find((item) => item.kind === "text" && hitTestItem(item, pt, hitRadius * 0.5));
      if (existing && existing.kind === "text") {
        dragTextIdRef.current = existing.id;
        dragTextStartRef.current = { itemPos: existing.position, touchPos: pt };
        void Haptics.selectionAsync();
      } else {
        dragTextIdRef.current = null;
        dragTextStartRef.current = null;
      }
      return;
    }

    const strokeW = strokeWidthFor(tool, size, width, height);
    let next: MarkupItem;
    if (tool === "pen" || tool === "highlighter") {
      next = {
        kind: "stroke",
        id: makeItemId(),
        tool,
        color,
        width: strokeW,
        opacity: tool === "highlighter" ? 0.38 : 1,
        points: [pt],
      };
    } else {
      next = {
        kind: tool,
        id: makeItemId(),
        color,
        width: strokeW,
        from: pt,
        to: pt,
      };
    }
    activeDraftRef.current = next;
    setDraft(next);
  });

  const handleDrawMove = useEffectEvent((x: number, y: number) => {
    if (cropping || textEditor !== null) return;
    const pt = toImagePoint(x, y);

    if (tool === "eraser") {
      const current = eraseWorkingRef.current;
      if (current === null) return;
      const after = eraseAtPoint(current, pt, hitRadius);
      if (after !== current) {
        eraseWorkingRef.current = after;
        eraseChangedRef.current = true;
        setLiveErased(after);
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
      return;
    }

    if (tool === "text" && dragTextIdRef.current && dragTextStartRef.current) {
      const { itemPos, touchPos } = dragTextStartRef.current;
      const movedPos: Point = {
        x: Math.max(0, Math.min(width, itemPos.x + (pt.x - touchPos.x))),
        y: Math.max(0, Math.min(height, itemPos.y + (pt.y - touchPos.y))),
      };
      const targetId = dragTextIdRef.current;
      const updated = items.map((item) =>
        item.id === targetId && item.kind === "text" ? { ...item, position: movedPos } : item,
      );
      eraseWorkingRef.current = updated;
      setLiveErased(updated);
      return;
    }

    const current = activeDraftRef.current;
    if (current === null) return;
    if (current.kind === "stroke") {
      const last = current.points[current.points.length - 1]!;
      const minDistance = Math.max(1.5, current.width * 0.22);
      if (!shouldAppendPoint(last, pt, minDistance)) return;
      const updated: MarkupItem = { ...current, points: [...current.points, pt] };
      activeDraftRef.current = updated;
      setDraft(updated);
      return;
    }
    if (current.kind === "arrow" || current.kind === "rect" || current.kind === "ellipse") {
      const updated: MarkupItem = { ...current, to: pt };
      activeDraftRef.current = updated;
      setDraft(updated);
    }
  });

  const handleDrawEnd = useEffectEvent(() => {
    if (tool === "eraser") {
      const working = eraseWorkingRef.current;
      const changed = eraseChangedRef.current;
      eraseWorkingRef.current = null;
      eraseChangedRef.current = false;
      setLiveErased(null);
      if (changed && working !== null) onCommitItems(working);
      return;
    }

    if (tool === "text") {
      const working = eraseWorkingRef.current;
      dragTextIdRef.current = null;
      dragTextStartRef.current = null;
      eraseWorkingRef.current = null;
      setLiveErased(null);
      if (working !== null) onCommitItems(working);
      return;
    }

    const finished = activeDraftRef.current;
    activeDraftRef.current = null;
    setDraft(null);
    if (finished === null) return;
    if (finished.kind !== "stroke" && finished.kind !== "text") {
      const span = Math.hypot(finished.to.x - finished.from.x, finished.to.y - finished.from.y);
      if (span < Math.max(4, finished.width * 0.5)) return;
    }
    onCommitItems([...items, finished]);
  });

  const handleTap = useEffectEvent((x: number, y: number) => {
    if (cropping || textEditor !== null || fitted.width <= 0) return;
    const pt = toImagePoint(x, y);
    if (tool === "text") {
      setTextEditor({ position: pt, value: "" });
      return;
    }
    if (tool === "eraser") {
      const after = eraseAtPoint(items, pt, hitRadius);
      if (after !== items) {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onCommitItems(after);
      }
      return;
    }
    if (tool === "pen" || tool === "highlighter") {
      const strokeW = strokeWidthFor(tool, size, width, height);
      onCommitItems([
        ...items,
        {
          kind: "stroke",
          id: makeItemId(),
          tool,
          color,
          width: strokeW,
          opacity: tool === "highlighter" ? 0.38 : 1,
          points: [pt],
        },
      ]);
    }
  });

  const commitTextLabel = () => {
    if (!textEditor) return;
    const trimmed = textEditor.value.trim();
    const position = textEditor.position;
    setTextEditor(null);
    if (trimmed.length === 0) return;
    onCommitItems([
      ...items,
      {
        kind: "text",
        id: makeItemId(),
        color,
        ink: inkForColor(color),
        fontSize: fontSizeFor(size, width, height),
        position,
        text: trimmed,
      },
    ]);
  };

  // Built once so Gesture Handler keeps stable native recognizers across strokes and zoom changes.
  const [gesture] = useState(() => {
    const drawPan = Gesture.Pan()
      .minPointers(1)
      .maxPointers(1)
      .minDistance(2)
      .onStart((event) => {
        if (!gesturesActive.get()) return;
        runOnJS(handleDrawStart)(event.x, event.y);
      })
      .onUpdate((event) => {
        if (!gesturesActive.get()) return;
        runOnJS(handleDrawMove)(event.x, event.y);
      })
      .onEnd(() => {
        if (!gesturesActive.get()) return;
        runOnJS(handleDrawEnd)();
      })
      .onFinalize((_, success) => {
        if (!success && gesturesActive.get()) runOnJS(handleDrawEnd)();
      });

    const drawTap = Gesture.Tap()
      .maxDistance(10)
      .onEnd((event) => {
        if (!gesturesActive.get()) return;
        runOnJS(handleTap)(event.x, event.y);
      });

    const pinch = Gesture.Pinch()
      .onStart(() => {
        if (!gesturesActive.get()) return;
        savedScale.set(scale.get());
      })
      .onUpdate((event) => {
        if (!gesturesActive.get()) return;
        const next = Math.max(MIN_SCALE, Math.min(MAX_SCALE, savedScale.get() * event.scale));
        scale.set(next);
      })
      .onEnd(() => {
        if (!gesturesActive.get()) return;
        const currentScale = scale.get();
        if (currentScale <= 1.04) {
          scale.set(withSpring(1, SPRING_CONFIG));
          translateX.set(withSpring(0, SPRING_CONFIG));
          translateY.set(withSpring(0, SPRING_CONFIG));
          savedScale.set(1);
          savedTx.set(0);
          savedTy.set(0);
          runOnJS(syncTransform)(1, 0, 0);
        } else {
          savedScale.set(currentScale);
          runOnJS(syncTransform)(currentScale, translateX.get(), translateY.get());
        }
      });

    const twoFingerPan = Gesture.Pan()
      .minPointers(2)
      .maxPointers(2)
      .onStart(() => {
        if (!gesturesActive.get()) return;
        savedTx.set(translateX.get());
        savedTy.set(translateY.get());
      })
      .onUpdate((event) => {
        if (!gesturesActive.get() || scale.get() <= 1.02) return;
        const box = viewportBox.get();
        const limitX = (box.width * (scale.get() - 1)) / 2 + 40;
        const limitY = (box.height * (scale.get() - 1)) / 2 + 40;
        translateX.set(Math.max(-limitX, Math.min(limitX, savedTx.get() + event.translationX)));
        translateY.set(Math.max(-limitY, Math.min(limitY, savedTy.get() + event.translationY)));
      })
      .onEnd(() => {
        if (!gesturesActive.get()) return;
        savedTx.set(translateX.get());
        savedTy.set(translateY.get());
        runOnJS(syncTransform)(scale.get(), translateX.get(), translateY.get());
      });

    return Gesture.Race(
      Gesture.Simultaneous(pinch, twoFingerPan),
      Gesture.Exclusive(drawPan, drawTap),
    );
  });

  const animatedCanvasStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.get() },
      { translateY: translateY.get() },
      { scale: scale.get() },
    ],
  }));

  const allItems = draft === null ? shownItems : [...shownItems, draft];

  return (
    <View
      style={styles.viewport}
      onLayout={(event) => {
        const nextLayout = event.nativeEvent.layout;
        setViewport({ width: nextLayout.width, height: nextLayout.height });
      }}
    >
      <GestureDetector gesture={gesture}>
        <Animated.View style={[styles.canvasLayer, animatedCanvasStyle]}>
          {fitted.width > 0 && fitted.height > 0 ? (
            <View
              style={{
                position: "absolute",
                left: fitted.x,
                top: fitted.y,
                width: fitted.width,
                height: fitted.height,
              }}
            >
              {/* Instant native placeholder behind the SVG image on the very first frame. */}
              <ExpoImage
                source={{ uri }}
                style={StyleSheet.absoluteFill}
                contentFit="fill"
                cachePolicy="memory"
              />
              <Svg
                ref={svgRef as RefObject<Svg | null>}
                width={fitted.width}
                height={fitted.height}
                viewBox={`0 0 ${width} ${height}`}
              >
                <SvgImage
                  href={{ uri }}
                  x={0}
                  y={0}
                  width={width}
                  height={height}
                  preserveAspectRatio="none"
                  onLoad={onSvgReady}
                />
                {allItems.map((item) => (
                  <MarkupNode key={item.id} item={item} />
                ))}
              </Svg>
            </View>
          ) : null}
        </Animated.View>
      </GestureDetector>

      {cropping && fitted.width > 0 ? (
        <CropOverlay fitted={fitted} crop={crop} onChange={onCropChange} />
      ) : null}

      {!cropping && transform.scale > 1.05 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reset zoom"
          onPress={resetZoom}
          style={styles.zoomBadge}
        >
          <AppText className="text-[12px] font-semibold text-white">
            {`${transform.scale.toFixed(1)}× · Reset`}
          </AppText>
        </Pressable>
      ) : null}

      {textEditor !== null ? (
        <View style={styles.textBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={commitTextLabel} />
          <View style={[styles.textBox, { backgroundColor: color }]}>
            <TextInput
              autoFocus
              multiline
              placeholder="Label…"
              placeholderTextColor={
                inkForColor(color) === "#FFFFFF" ? "rgba(255,255,255,0.65)" : "rgba(28,28,30,0.55)"
              }
              value={textEditor.value}
              onChangeText={(value) => setTextEditor({ ...textEditor, value })}
              onSubmitEditing={commitTextLabel}
              returnKeyType="done"
              style={[styles.textInput, { color: inkForColor(color) }]}
            />
          </View>
          <View className="mt-3 flex-row gap-3">
            <Pressable
              accessibilityRole="button"
              onPress={() => setTextEditor(null)}
              style={styles.textActionMuted}
            >
              <AppText className="text-[14px] font-medium text-white">Cancel</AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={commitTextLabel}
              style={styles.textActionDone}
            >
              <AppText className="text-[14px] font-semibold text-black">Place</AppText>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function MarkupNode(props: { readonly item: MarkupItem }) {
  const { item } = props;
  switch (item.kind) {
    case "stroke":
      return (
        <Path
          d={smoothPath(item.points)}
          stroke={item.color}
          strokeWidth={item.width}
          strokeOpacity={item.opacity}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      );
    case "arrow": {
      const { shaft, head } = arrowPaths(item.from, item.to, item.width);
      return (
        <G>
          <Path
            d={shaft}
            stroke={item.color}
            strokeWidth={item.width}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          {head.length > 0 ? (
            <Path
              d={head}
              stroke={item.color}
              strokeWidth={item.width}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ) : null}
        </G>
      );
    }
    case "rect": {
      const rect = rectOf(item.from, item.to);
      const radius = Math.min(rect.width / 2, rect.height / 2, item.width * 1.4);
      return (
        <SvgRect
          x={rect.x}
          y={rect.y}
          width={rect.width}
          height={rect.height}
          rx={radius}
          ry={radius}
          stroke={item.color}
          strokeWidth={item.width}
          fill="none"
        />
      );
    }
    case "ellipse": {
      const { cx, cy, rx, ry } = ellipseOf(item.from, item.to);
      return (
        <Ellipse
          cx={cx}
          cy={cy}
          rx={rx}
          ry={ry}
          stroke={item.color}
          strokeWidth={item.width}
          fill="none"
        />
      );
    }
    case "text": {
      const box = textCalloutBounds(item);
      const rawLines = item.text.split("\n");
      const lineHeight = item.fontSize * 1.24;
      const radius = Math.min(box.height / 2, item.fontSize * 0.45);
      const firstBaselineY =
        item.position.y - ((rawLines.length - 1) * lineHeight) / 2 + item.fontSize * 0.36;
      const rows = rawLines.map((line, lineNumber) => ({
        id: `${item.id}:${lineNumber}:${line}`,
        line,
        y: firstBaselineY + lineNumber * lineHeight,
      }));
      return (
        <G>
          <SvgRect
            x={box.x}
            y={box.y}
            width={box.width}
            height={box.height}
            rx={radius}
            ry={radius}
            fill={item.color}
            fillOpacity={0.94}
            stroke="rgba(0,0,0,0.22)"
            strokeWidth={Math.max(1.5, item.fontSize * 0.05)}
          />
          {rows.map((row) => (
            <SvgText
              key={row.id}
              x={item.position.x}
              y={row.y}
              fill={item.ink}
              fontSize={item.fontSize}
              fontWeight="700"
              textAnchor="middle"
            >
              {row.line}
            </SvgText>
          ))}
        </G>
      );
    }
  }
}

const styles = StyleSheet.create({
  viewport: {
    flex: 1,
    overflow: "hidden",
    backgroundColor: "#000000",
  },
  canvasLayer: {
    flex: 1,
  },
  zoomBadge: {
    position: "absolute",
    top: 10,
    alignSelf: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(28, 28, 30, 0.84)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255, 255, 255, 0.22)",
  },
  textBackdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  textBox: {
    minWidth: 160,
    maxWidth: 320,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  textInput: {
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
    minHeight: 28,
  },
  textActionMuted: {
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
  },
  textActionDone: {
    paddingHorizontal: 20,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
  },
});
