// Full-screen photo markup studio modeled on iOS Screenshot Markup: opens ready to draw on the
// very first touch, with pen, highlighter, arrow, box, circle, text callout, eraser, crop,
// 90° rotation, pinch-to-zoom, and full undo/redo.

import * as Haptics from "expo-haptics";
import type { ImagePickerAsset } from "expo-image-picker";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText, type AppSymbolName, SymbolView } from "../../upstream/attach";
import { type CropRect, FULL_CROP, isFullCrop } from "./geometry";
import {
  cropMarkupImage,
  exportSvgToAsset,
  prepareMarkupImage,
  rotateMarkupImageCW,
  type SvgExportHandle,
} from "./imageOps";
import { MarkupCanvas } from "./MarkupCanvas";
import {
  canRedo,
  canUndo,
  clearItems,
  commitImageChange,
  commitItems,
  createHistory,
  DEFAULT_MARKUP_COLOR,
  hasMarkupChanges,
  MARKUP_COLORS,
  type MarkupHistory,
  type MarkupSize,
  type MarkupTool,
  redo,
  undo,
} from "./model";

export interface MarkupSource {
  readonly uri: string;
  readonly width?: number;
  readonly height?: number;
  readonly fileName?: string;
}

const TOOL_BUTTONS: readonly {
  readonly id: MarkupTool;
  readonly label: string;
  readonly icon: AppSymbolName;
}[] = [
  { id: "pen", label: "Pen", icon: { ios: "pencil.tip", android: "edit" } },
  { id: "highlighter", label: "Highlighter", icon: { ios: "highlighter", android: "edit" } },
  { id: "arrow", label: "Arrow", icon: "arrow.up.right" },
  { id: "rect", label: "Rectangle", icon: { ios: "square", android: "edit" } },
  { id: "ellipse", label: "Circle", icon: "circle" },
  { id: "text", label: "Text", icon: "textformat" },
  { id: "eraser", label: "Eraser", icon: { ios: "eraser", android: "remove" } },
];

const SIZE_OPTIONS: readonly {
  readonly id: MarkupSize;
  readonly label: string;
  readonly dot: number;
}[] = [
  { id: "sm", label: "Fine stroke", dot: 6 },
  { id: "md", label: "Medium stroke", dot: 10 },
  { id: "lg", label: "Bold stroke", dot: 15 },
];

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function buildFinalMarkupAsset(
  history: MarkupHistory,
  svg: SvgExportHandle | null,
  svgReady: boolean,
  fileName: string,
): Promise<ImagePickerAsset> {
  const { present } = history;
  if (present.items.length > 0 && svg !== null) {
    if (!svgReady) await wait(120);
    return exportSvgToAsset(svg, fileName, present.width, present.height);
  }
  const stem = fileName.replace(/\.[^.]+$/, "") || "photo";
  return {
    type: "image",
    uri: present.uri,
    fileName: hasMarkupChanges(history) ? `${stem}-edited.jpg` : `${stem}.jpg`,
    mimeType: "image/jpeg",
    width: present.width,
    height: present.height,
  };
}

export function ImageMarkup(props: {
  readonly source: MarkupSource;
  /** Left action label ("Retake" from Camera, "Cancel" from Recents). */
  readonly backLabel: string;
  /** Primary confirm label ("Add" or "Next"). */
  readonly confirmLabel?: string;
  /** Optional subtitle when marking up several picked photos in sequence (e.g. "1 of 3"). */
  readonly stepLabel?: string;
  readonly onBack: () => void;
  readonly onConfirm: (asset: ImagePickerAsset) => Promise<void> | void;
}) {
  const insets = useSafeAreaInsets();
  const svgRef = useRef<SvgExportHandle | null>(null);
  const [history, setHistory] = useState<MarkupHistory | null>(null);
  const [preparing, setPreparing] = useState(true);
  const [svgReady, setSvgReady] = useState(false);
  const [busy, setBusy] = useState(false);

  const [tool, setTool] = useState<MarkupTool>("pen");
  const [color, setColor] = useState(DEFAULT_MARKUP_COLOR);
  const [size, setSize] = useState<MarkupSize>("md");
  const [cropping, setCropping] = useState(false);
  const [crop, setCrop] = useState<CropRect>(FULL_CROP);

  const onBack = useEffectEvent(props.onBack);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Normalize the incoming photo once into an upright, GPS-free working copy for the SVG canvas.
  useEffect(() => {
    let live = true;
    void prepareMarkupImage(props.source.uri)
      .then((prepared) => {
        if (!live) return;
        setHistory(createHistory(prepared));
        setPreparing(false);
      })
      .catch((error: unknown) => {
        if (!live) return;
        setPreparing(false);
        Alert.alert(
          "Couldn't open photo",
          error instanceof Error ? error.message : "Try taking or picking it again.",
          [{ text: "OK", onPress: () => onBack() }],
        );
      });
    return () => {
      live = false;
    };
  }, [props.source.uri]);

  const present = history?.present ?? null;
  const fileName = props.source.fileName ?? "photo.jpg";

  /** Bakes any active annotations onto the working image before a destructive crop or rotation. */
  const flattenIfAnnotated = async (): Promise<{
    readonly uri: string;
    readonly width: number;
    readonly height: number;
  } | null> => {
    if (!present) return null;
    if (present.items.length === 0) {
      return { uri: present.uri, width: present.width, height: present.height };
    }
    const handle = svgRef.current;
    if (!handle) {
      return { uri: present.uri, width: present.width, height: present.height };
    }
    if (!svgReady) await wait(120);
    const baked = await exportSvgToAsset(handle, fileName, present.width, present.height);
    return { uri: baked.uri, width: baked.width, height: baked.height };
  };

  const handleRotate = async () => {
    if (!present || busy) return;
    setBusy(true);
    void Haptics.selectionAsync();
    try {
      const base = await flattenIfAnnotated();
      if (!base) {
        setBusy(false);
        return;
      }
      const rotated = await rotateMarkupImageCW(base.uri);
      setSvgReady(false);
      setHistory((current) => (current ? commitImageChange(current, rotated) : current));
      setCrop(FULL_CROP);
      setBusy(false);
    } catch (error: unknown) {
      setBusy(false);
      Alert.alert("Couldn't rotate photo", error instanceof Error ? error.message : "Try again.");
    }
  };

  const handleApplyCrop = async () => {
    if (!present || busy) return;
    if (isFullCrop(crop)) {
      setCropping(false);
      return;
    }
    setBusy(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const base = await flattenIfAnnotated();
      if (!base) {
        setBusy(false);
        return;
      }
      const cropped = await cropMarkupImage(base.uri, crop, base.width, base.height);
      setSvgReady(false);
      setHistory((current) => (current ? commitImageChange(current, cropped) : current));
      setCropping(false);
      setCrop(FULL_CROP);
      setBusy(false);
    } catch (error: unknown) {
      setBusy(false);
      Alert.alert("Couldn't crop photo", error instanceof Error ? error.message : "Try again.");
    }
  };

  const handleConfirm = async () => {
    if (!history || !present || busy) return;
    setBusy(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const asset = await buildFinalMarkupAsset(history, svgRef.current, svgReady, fileName);
      await props.onConfirm(asset);
    } catch (error: unknown) {
      Alert.alert("Couldn't save markup", error instanceof Error ? error.message : "Try again.");
      setBusy(false);
    }
  };

  const undoEnabled = history !== null && canUndo(history) && !busy && !cropping;
  const redoEnabled = history !== null && canRedo(history) && !busy && !cropping;
  const hasStrokes = (present?.items.length ?? 0) > 0;

  return (
    <View style={styles.root}>
      {/* Top Bar */}
      <View
        style={[
          styles.topBar,
          {
            paddingTop: Math.max(insets.top, 12) + 4,
            paddingHorizontal: Math.max(insets.left, insets.right, 14),
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={props.backLabel}
          disabled={busy}
          onPress={() => {
            if (cropping) {
              setCropping(false);
              setCrop(FULL_CROP);
              return;
            }
            props.onBack();
          }}
          style={styles.pillButton}
        >
          <AppText className="text-[15px] font-medium text-white">
            {cropping ? "Cancel" : props.backLabel}
          </AppText>
        </Pressable>

        {!cropping ? (
          <View style={styles.topCenter}>
            <StudioIconButton
              icon="arrow.uturn.backward"
              label="Undo"
              disabled={!undoEnabled}
              onPress={() => {
                void Haptics.selectionAsync();
                setHistory((current) => (current ? undo(current) : current));
              }}
            />
            <StudioIconButton
              icon="arrow.uturn.forward"
              label="Redo"
              disabled={!redoEnabled}
              onPress={() => {
                void Haptics.selectionAsync();
                setHistory((current) => (current ? redo(current) : current));
              }}
            />
            <StudioIconButton
              icon={{ ios: "crop", android: "edit" }}
              label="Crop"
              disabled={busy || present === null}
              onPress={() => {
                void Haptics.selectionAsync();
                setCrop(FULL_CROP);
                setCropping(true);
              }}
            />
            <StudioIconButton
              icon={{ ios: "rotate.right", android: "build" }}
              label="Rotate"
              disabled={busy || present === null}
              onPress={() => void handleRotate()}
            />
            {hasStrokes ? (
              <StudioIconButton
                icon="trash"
                label="Clear drawing"
                disabled={busy}
                onPress={() => {
                  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                  setHistory((current) => (current ? clearItems(current) : current));
                }}
              />
            ) : null}
          </View>
        ) : (
          <AppText className="text-[15px] font-semibold text-white">Crop & Rotate</AppText>
        )}

        {cropping ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Apply crop"
            disabled={busy}
            onPress={() => void handleApplyCrop()}
            style={styles.confirmPill}
          >
            {busy ? (
              <ActivityIndicator size="small" color="#000000" />
            ) : (
              <AppText className="text-[15px] font-semibold text-black">Done</AppText>
            )}
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={props.confirmLabel ?? "Add"}
            disabled={busy || present === null}
            onPress={() => void handleConfirm()}
            style={styles.confirmPill}
          >
            {busy ? (
              <ActivityIndicator size="small" color="#000000" />
            ) : (
              <AppText className="text-[15px] font-semibold text-black">
                {props.confirmLabel ?? "Add"}
              </AppText>
            )}
          </Pressable>
        )}
      </View>

      {props.stepLabel ? (
        <View pointerEvents="none" style={styles.stepPill}>
          <AppText className="text-[12px] font-medium text-white/80">{props.stepLabel}</AppText>
        </View>
      ) : null}

      {/* Main Drawing / Crop Canvas */}
      <View style={styles.canvasHost}>
        {preparing || present === null ? (
          <View style={styles.loading}>
            <ActivityIndicator size="large" color="#FFFFFF" />
          </View>
        ) : (
          <MarkupCanvas
            svgRef={svgRef}
            uri={present.uri}
            width={present.width}
            height={present.height}
            items={present.items}
            tool={tool}
            color={color}
            size={size}
            cropping={cropping}
            crop={crop}
            onCropChange={setCrop}
            onCommitItems={(items) =>
              setHistory((current) => (current ? commitItems(current, items) : current))
            }
            onSvgReady={() => setSvgReady(true)}
          />
        )}
      </View>

      {/* Bottom Dock */}
      <View
        style={[
          styles.dock,
          {
            paddingBottom: Math.max(insets.bottom, 12) + 4,
            paddingHorizontal: Math.max(insets.left, insets.right, 12),
          },
        ]}
      >
        {cropping ? (
          <View style={styles.cropControls}>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => void handleRotate()}
              style={styles.cropControlPill}
            >
              <SymbolView
                name={{ ios: "rotate.right", android: "build" }}
                size={16}
                tintColor="#FFFFFF"
                type="monochrome"
              />
              <AppText className="text-[14px] font-medium text-white">Rotate 90°</AppText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={isFullCrop(crop)}
              onPress={() => {
                void Haptics.selectionAsync();
                setCrop(FULL_CROP);
              }}
              style={[styles.cropControlPill, isFullCrop(crop) ? styles.disabled : null]}
            >
              <AppText className="text-[14px] font-medium text-white">Reset</AppText>
            </Pressable>
          </View>
        ) : (
          <View style={styles.dockInner}>
            {/* Row 1: Colors + Stroke Weight */}
            {tool !== "eraser" ? (
              <View style={styles.paletteRow}>
                <View style={styles.swatches}>
                  {MARKUP_COLORS.map((swatch) => {
                    const selected = swatch.value === color;
                    return (
                      <Pressable
                        key={swatch.id}
                        accessibilityRole="button"
                        accessibilityLabel={swatch.label}
                        accessibilityState={{ selected }}
                        onPress={() => {
                          void Haptics.selectionAsync();
                          setColor(swatch.value);
                        }}
                        style={[styles.swatchRing, selected ? styles.swatchRingSelected : null]}
                      >
                        <View
                          style={[
                            styles.swatchDot,
                            { backgroundColor: swatch.value },
                            swatch.id === "black" ? styles.swatchBorderDark : null,
                          ]}
                        />
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.divider} />

                <View style={styles.sizes}>
                  {SIZE_OPTIONS.map((option) => {
                    const selected = option.id === size;
                    return (
                      <Pressable
                        key={option.id}
                        accessibilityRole="button"
                        accessibilityLabel={option.label}
                        accessibilityState={{ selected }}
                        onPress={() => {
                          void Haptics.selectionAsync();
                          setSize(option.id);
                        }}
                        style={[styles.sizeButton, selected ? styles.sizeButtonSelected : null]}
                      >
                        <View
                          style={{
                            width: option.dot,
                            height: option.dot,
                            borderRadius: option.dot / 2,
                            backgroundColor: selected ? "#000000" : "#FFFFFF",
                          }}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : (
              <View style={styles.eraserHint}>
                <AppText className="text-[13px] font-medium text-white/75">
                  Tap or drag across any mark to erase it
                </AppText>
              </View>
            )}

            {/* Row 2: Tool Bar */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.toolsRow}
            >
              {TOOL_BUTTONS.map((entry) => {
                const active = tool === entry.id;
                return (
                  <Pressable
                    key={entry.id}
                    accessibilityRole="button"
                    accessibilityLabel={entry.label}
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setTool(entry.id);
                    }}
                    style={[styles.toolButton, active ? styles.toolButtonActive : null]}
                  >
                    <SymbolView
                      name={entry.icon}
                      size={19}
                      weight={active ? "semibold" : "regular"}
                      tintColor={active ? "#000000" : "#FFFFFF"}
                      type="monochrome"
                    />
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}
      </View>
    </View>
  );
}

function StudioIconButton(props: {
  readonly icon: AppSymbolName;
  readonly label: string;
  readonly disabled?: boolean;
  readonly onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      disabled={props.disabled}
      onPress={props.onPress}
      style={[styles.iconCircle, props.disabled ? styles.disabled : null]}
    >
      <SymbolView name={props.icon} size={17} tintColor="#FFFFFF" type="monochrome" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#000000",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingBottom: 10,
    backgroundColor: "#000000",
  },
  topCenter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  pillButton: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.14)",
  },
  confirmPill: {
    height: 36,
    minWidth: 68,
    paddingHorizontal: 18,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.12)",
  },
  disabled: {
    opacity: 0.32,
  },
  stepPill: {
    alignSelf: "center",
    marginBottom: 4,
  },
  canvasHost: {
    flex: 1,
  },
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  dock: {
    paddingTop: 10,
    backgroundColor: "#000000",
  },
  dockInner: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 460,
    borderRadius: 24,
    backgroundColor: "rgba(28, 28, 30, 0.94)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255, 255, 255, 0.14)",
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 10,
  },
  paletteRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  swatches: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  swatchRing: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "transparent",
  },
  swatchRingSelected: {
    borderColor: "#FFFFFF",
  },
  swatchDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
  },
  swatchBorderDark: {
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.35)",
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    height: 20,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
  },
  sizes: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  sizeButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.1)",
  },
  sizeButtonSelected: {
    backgroundColor: "#FFFFFF",
  },
  eraserHint: {
    height: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  toolsRow: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  toolButton: {
    width: 44,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.08)",
  },
  toolButtonActive: {
    backgroundColor: "#FFFFFF",
  },
  cropControls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  cropControlPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.14)",
  },
});
