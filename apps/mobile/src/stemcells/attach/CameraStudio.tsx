// Full-screen Camera Studio for Add to Chat: live photo & video capture with pinch-to-zoom,
// flash/torch, front/back flip, pause/resume video recording, looping video review, and
// immediate photo markup (like iOS Screenshot Markup) the instant a shutter tap lands.

import {
  CameraView,
  type CameraMode,
  type CameraType,
  type FlashMode,
  useCameraPermissions,
  useMicrophonePermissions,
} from "expo-camera";
import * as Haptics from "expo-haptics";
import type { ImagePickerAsset } from "expo-image-picker";
import { useVideoPlayer, type VideoPlayer, VideoView } from "expo-video";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  type AppSymbolName,
  AppText,
  FILE_ATTACHMENT_MAX_UPLOAD_BYTES,
  SymbolView,
  videoMimeType,
} from "../upstream/attach";
import { placelessCopy } from "./library";
import { ImageMarkup, type MarkupSource } from "./markup/ImageMarkup";

const MAX_VIDEO_DURATION_SECONDS = 180;
// Keep recorded clips safely beneath the server's upload cap with headroom for container overhead.
const MAX_VIDEO_RECORD_BYTES = Math.min(250 * 1024 * 1024, FILE_ATTACHMENT_MAX_UPLOAD_BYTES);

const ZOOM_PRESETS: readonly { readonly label: string; readonly value: number }[] = [
  { label: "1×", value: 0 },
  { label: "2×", value: 0.14 },
  { label: "3×", value: 0.3 },
];

async function deleteTempFile(uri: string): Promise<void> {
  try {
    const { File } = await import("expo-file-system");
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Cache files are reclaimed automatically if deletion fails.
  }
}

async function measureFileSize(uri: string): Promise<number | null> {
  try {
    const { File } = await import("expo-file-system");
    const size = new File(uri).size;
    return size !== null && size > 0 ? size : null;
  } catch {
    return null;
  }
}

function applyPlayerMute(player: VideoPlayer, muted: boolean): void {
  player.muted = muted;
}

function errorMessageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Try again.";
}

async function buildPlacelessVideoAsset(
  uri: string,
  durationSec: number,
  fallbackSize: number | null,
): Promise<ImagePickerAsset> {
  const fileName = `video-${Date.now()}.mov`;
  const cleanUri = await placelessCopy(`cam-${Date.now()}`, uri, fileName);
  const size = (await measureFileSize(cleanUri)) ?? fallbackSize ?? undefined;
  return {
    type: "video",
    uri: cleanUri,
    fileName,
    mimeType: videoMimeType({ name: cleanUri, mimeType: "" }) ?? "video/quicktime",
    fileSize: size,
    width: 0,
    height: 0,
    duration: Math.round(durationSec * 1000),
  };
}

type CaptureStage =
  | { readonly kind: "viewfinder" }
  | { readonly kind: "photo"; readonly photo: MarkupSource }
  | {
      readonly kind: "video";
      readonly uri: string;
      readonly durationSec: number;
      readonly fileSizeBytes: number | null;
    };

export function CameraStudio(props: {
  readonly onClose: () => void;
  readonly onComplete: (asset: ImagePickerAsset) => Promise<void> | void;
  readonly onOpenLibrary?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [micPermission, requestMicPermission] = useMicrophonePermissions();

  const cameraRef = useRef<CameraView | null>(null);
  const [stage, setStage] = useState<CaptureStage>({ kind: "viewfinder" });
  const [mode, setMode] = useState<CameraMode>("picture");
  const [facing, setFacing] = useState<CameraType>("back");
  const [flash, setFlash] = useState<FlashMode>("auto");
  const [torch, setTorch] = useState(false);
  const [muted, setMuted] = useState(false);
  const [zoom, setZoom] = useState(0);
  const [cameraReady, setCameraReady] = useState(false);
  const [mountError, setMountError] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingPaused, setRecordingPaused] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [recordingBytes, setRecordingBytes] = useState<number | null>(null);
  const [canTogglePause, setCanTogglePause] = useState(false);

  const askedCameraRef = useRef(false);
  const askedMicRef = useRef(false);
  const recordingStartedAtRef = useRef(0);
  const recordingSecRef = useRef(0);
  const recordingBytesRef = useRef<number | null>(null);
  const zoomValue = useSharedValue(0);
  const pinchStartZoom = useSharedValue(0);
  const shutterFlash = useSharedValue(0);
  const shutterRadius = useSharedValue(31);
  const shutterScale = useSharedValue(1);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Keep the shared zoom value in step with preset taps for pinch start.
  useEffect(() => {
    zoomValue.set(zoom);
  }, [zoom, zoomValue]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Request camera permission automatically when the studio opens if undetermined.
  useEffect(() => {
    if (askedCameraRef.current) return;
    if (cameraPermission && !cameraPermission.granted && cameraPermission.canAskAgain) {
      askedCameraRef.current = true;
      void requestCameraPermission();
    }
  }, [cameraPermission, requestCameraPermission]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Request microphone permission once when entering video mode; denied mic stays muted via derived effectiveMuted.
  useEffect(() => {
    if (mode !== "video") return;
    if (micPermission?.granted || (micPermission && !micPermission.canAskAgain)) return;
    if (askedMicRef.current) return;
    askedMicRef.current = true;
    void requestMicPermission();
  }, [mode, micPermission, requestMicPermission]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Drive the visible recording timer even before native progress callbacks arrive.
  useEffect(() => {
    if (!recording || recordingPaused) return;
    const interval = setInterval(() => {
      const elapsed = Math.max(0, (Date.now() - recordingStartedAtRef.current) / 1000);
      if (elapsed > recordingSecRef.current) {
        recordingSecRef.current = elapsed;
        setRecordingSec(elapsed);
      }
    }, 250);
    return () => clearInterval(interval);
  }, [recording, recordingPaused]);

  const flashStyle = useAnimatedStyle(() => ({
    opacity: shutterFlash.get(),
  }));

  const shutterInnerStyle = useAnimatedStyle(() => ({
    borderRadius: shutterRadius.get(),
    transform: [{ scale: shutterScale.get() }],
  }));

  const updateZoomFromPinch = useEffectEvent((nextZoom: number) => {
    setZoom(nextZoom);
  });

  const flipFacing = useEffectEvent(() => {
    if (recording) return;
    void Haptics.selectionAsync();
    setFacing((current) => (current === "back" ? "front" : "back"));
    setZoom(0);
    setTorch(false);
  });

  const [viewfinderGesture] = useState(() => {
    const pinch = Gesture.Pinch()
      .onStart(() => {
        pinchStartZoom.set(zoomValue.get());
      })
      .onUpdate((event) => {
        const delta = (event.scale - 1) * 0.28;
        const next = Math.max(0, Math.min(0.65, pinchStartZoom.get() + delta));
        runOnJS(updateZoomFromPinch)(next);
      });

    const doubleTap = Gesture.Tap()
      .numberOfTaps(2)
      .onEnd(() => {
        runOnJS(flipFacing)();
      });

    return Gesture.Simultaneous(pinch, doubleTap);
  });

  const cycleFlash = () => {
    void Haptics.selectionAsync();
    if (mode === "video") {
      setTorch((current) => !current);
      return;
    }
    setFlash((current) => (current === "auto" ? "on" : current === "on" ? "off" : "auto"));
  };

  const switchMode = (next: CameraMode) => {
    if (recording || capturing || next === mode) return;
    void Haptics.selectionAsync();
    setMode(next);
    setTorch(false);
  };

  const takePhoto = async () => {
    const camera = cameraRef.current;
    if (!camera || !cameraReady || capturing) return;
    setCapturing(true);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    shutterFlash.set(
      withSequence(withTiming(0.75, { duration: 45 }), withTiming(0, { duration: 160 })),
    );
    try {
      const picture = await camera.takePictureAsync({
        quality: 0.95,
        exif: false,
      });
      setCapturing(false);
      if (!picture) {
        Alert.alert("Couldn't take photo", "Try again.");
        return;
      }
      if (!picture.uri) {
        Alert.alert("Couldn't take photo", "Try again.");
        return;
      }
      setStage({
        kind: "photo",
        photo: {
          uri: picture.uri,
          width: picture.width,
          height: picture.height,
          fileName: `photo-${Date.now()}.jpg`,
        },
      });
    } catch (error: unknown) {
      setCapturing(false);
      Alert.alert("Couldn't take photo", errorMessageOf(error));
    }
  };

  const startOrStopRecording = async () => {
    const camera = cameraRef.current;
    if (!camera || !cameraReady) return;
    if (recording) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      shutterRadius.set(withSpring(31, { damping: 20, stiffness: 280 }));
      shutterScale.set(withSpring(1, { damping: 20, stiffness: 280 }));
      camera.stopRecording();
      return;
    }

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setRecording(true);
    setRecordingPaused(false);
    recordingStartedAtRef.current = Date.now();
    recordingSecRef.current = 0;
    recordingBytesRef.current = null;
    setRecordingSec(0);
    setRecordingBytes(null);
    shutterRadius.set(withSpring(10, { damping: 20, stiffness: 280 }));
    shutterScale.set(withSpring(0.56, { damping: 20, stiffness: 280 }));

    try {
      const result = await camera.recordAsync({
        maxDuration: MAX_VIDEO_DURATION_SECONDS,
        maxFileSize: MAX_VIDEO_RECORD_BYTES,
        progressUpdateInterval: 0.25,
      });
      setRecording(false);
      setRecordingPaused(false);
      shutterRadius.set(withSpring(31, { damping: 20, stiffness: 280 }));
      shutterScale.set(withSpring(1, { damping: 20, stiffness: 280 }));
      if (!result) return;
      if (!result.uri) return;
      setStage({
        kind: "video",
        uri: result.uri,
        durationSec: Math.max(0.5, recordingSecRef.current),
        fileSizeBytes: recordingBytesRef.current,
      });
    } catch (error: unknown) {
      setRecording(false);
      setRecordingPaused(false);
      shutterRadius.set(withSpring(31, { damping: 20, stiffness: 280 }));
      shutterScale.set(withSpring(1, { damping: 20, stiffness: 280 }));
      Alert.alert("Couldn't record video", errorMessageOf(error));
    }
  };

  const handleTogglePause = async () => {
    const camera = cameraRef.current;
    if (!camera || !recording || !canTogglePause) return;
    void Haptics.selectionAsync();
    try {
      await camera.toggleRecordingAsync();
      setRecordingPaused((paused) => !paused);
    } catch {
      // Ignore if native recording already finished.
    }
  };

  if (stage.kind === "photo") {
    return (
      <ImageMarkup
        key={stage.photo.uri}
        source={stage.photo}
        backLabel="Retake"
        confirmLabel="Add"
        onBack={() => {
          void deleteTempFile(stage.photo.uri);
          setStage({ kind: "viewfinder" });
        }}
        onConfirm={props.onComplete}
      />
    );
  }

  if (stage.kind === "video") {
    return (
      <VideoReview
        uri={stage.uri}
        durationSec={stage.durationSec}
        fileSizeBytes={stage.fileSizeBytes}
        onRetake={() => {
          void deleteTempFile(stage.uri);
          setStage({ kind: "viewfinder" });
        }}
        onConfirm={props.onComplete}
      />
    );
  }

  if (cameraPermission && !cameraPermission.granted) {
    return (
      <View
        style={[
          styles.permissionScreen,
          { paddingTop: Math.max(insets.top, 16), paddingBottom: Math.max(insets.bottom, 24) },
        ]}
      >
        <View style={styles.permissionHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={props.onClose}
            style={styles.circleButton}
          >
            <SymbolView name="xmark" size={18} tintColor="#FFFFFF" type="monochrome" />
          </Pressable>
        </View>
        <View style={styles.permissionCard}>
          <SymbolView name="camera" size={34} tintColor="#FFFFFF" type="monochrome" />
          <AppText className="mt-3 text-center text-[18px] font-semibold text-white">
            Camera access is off
          </AppText>
          <AppText className="mt-1.5 text-center text-[14px] text-white/70">
            Allow camera access to take photos and videos straight into a chat.
          </AppText>
          <View className="mt-5 flex-row gap-3">
            {cameraPermission.canAskAgain ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => void requestCameraPermission()}
                style={styles.primaryLightPill}
              >
                <AppText className="text-[15px] font-semibold text-black">Allow Camera</AppText>
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                onPress={() => void Linking.openSettings()}
                style={styles.primaryLightPill}
              >
                <AppText className="text-[15px] font-semibold text-black">Open Settings</AppText>
              </Pressable>
            )}
          </View>
        </View>
      </View>
    );
  }

  const flashIcon: AppSymbolName =
    mode === "video"
      ? torch
        ? { ios: "flashlight.on.fill", android: "bolt" }
        : { ios: "flashlight.off.fill", android: "bolt" }
      : flash === "on"
        ? { ios: "bolt.fill", android: "bolt" }
        : flash === "auto"
          ? { ios: "bolt.badge.automatic.fill", android: "bolt" }
          : { ios: "bolt.slash.fill", android: "bolt" };

  const effectiveMuted = muted || !micPermission?.granted;

  return (
    <View style={styles.root}>
      {/* Live Camera Viewfinder */}
      <GestureDetector gesture={viewfinderGesture}>
        <View style={styles.viewfinder}>
          {mountError === null ? (
            <CameraView
              ref={cameraRef}
              style={StyleSheet.absoluteFill}
              mode={mode}
              facing={facing}
              flash={flash}
              enableTorch={mode === "video" && torch}
              mute={effectiveMuted}
              zoom={zoom}
              videoQuality="1080p"
              videoStabilizationMode="auto"
              mirror={facing === "front"}
              onCameraReady={() => {
                setCameraReady(true);
                setCanTogglePause(
                  cameraRef.current?.getSupportedFeatures().toggleRecordingAsyncAvailable ?? false,
                );
              }}
              onMountError={(event) => {
                setMountError(event.message || "The camera isn't available on this device.");
              }}
              onRecordingProgress={(event) => {
                recordingSecRef.current = event.duration;
                recordingBytesRef.current = event.fileSize;
                setRecordingSec(event.duration);
                setRecordingBytes(event.fileSize);
              }}
            />
          ) : (
            <View style={styles.unavailableCard}>
              <SymbolView name="camera" size={34} tintColor="#FFFFFF" type="monochrome" />
              <AppText className="mt-3 text-center text-[17px] font-semibold text-white">
                Camera unavailable
              </AppText>
              <AppText className="mt-1.5 text-center text-[14px] text-white/70">
                {mountError}
              </AppText>
              {props.onOpenLibrary ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={props.onOpenLibrary}
                  style={[styles.primaryLightPill, { marginTop: 18 }]}
                >
                  <AppText className="text-[15px] font-semibold text-black">
                    Choose from Photos
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          )}
          <Animated.View pointerEvents="none" style={[styles.shutterFlashOverlay, flashStyle]} />
        </View>
      </GestureDetector>

      {/* Top Controls */}
      <View
        pointerEvents="box-none"
        style={[
          styles.topBar,
          {
            paddingTop: Math.max(insets.top, 12) + 4,
            paddingHorizontal: Math.max(insets.left, insets.right, 16),
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close camera"
          disabled={recording}
          onPress={props.onClose}
          style={[styles.circleButton, recording ? styles.hidden : null]}
        >
          <SymbolView name="xmark" size={18} tintColor="#FFFFFF" type="monochrome" />
        </Pressable>

        {recording ? (
          <View style={styles.recordingBadge}>
            <View
              style={[styles.recordingDot, recordingPaused ? styles.recordingDotPaused : null]}
            />
            <AppText className="text-[14px] font-semibold text-white">
              {formatSeconds(recordingSec)}
            </AppText>
            {recordingBytes !== null && recordingBytes > 0 ? (
              <AppText className="text-[12px] text-white/70">
                {`· ${formatMegabytes(recordingBytes)}`}
              </AppText>
            ) : null}
          </View>
        ) : (
          <View />
        )}

        <View style={styles.topRightGroup}>
          {mode === "video" && !recording ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={effectiveMuted ? "Unmute microphone" : "Mute microphone"}
              onPress={() => {
                void Haptics.selectionAsync();
                if (!micPermission?.granted && micPermission?.canAskAgain) {
                  void requestMicPermission().then((res) => setMuted(!res.granted));
                  return;
                }
                if (!micPermission?.granted) {
                  Alert.alert(
                    "Microphone is off",
                    "Turn on microphone access in Settings to record video with sound.",
                    [
                      { text: "Keep Muted", style: "cancel" },
                      { text: "Open Settings", onPress: () => void Linking.openSettings() },
                    ],
                  );
                  return;
                }
                setMuted((current) => !current);
              }}
              style={[styles.circleButton, effectiveMuted ? styles.circleButtonMuted : null]}
            >
              <SymbolView
                name={effectiveMuted ? { ios: "mic.slash.fill", android: "remove" } : "mic"}
                size={17}
                tintColor={effectiveMuted ? "#FFCC00" : "#FFFFFF"}
                type="monochrome"
              />
            </Pressable>
          ) : null}

          {facing === "back" ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                mode === "video" ? (torch ? "Turn torch off" : "Turn torch on") : `Flash: ${flash}`
              }
              onPress={cycleFlash}
              style={[
                styles.circleButton,
                (mode === "video" && torch) || (mode === "picture" && flash === "on")
                  ? styles.circleButtonActive
                  : null,
              ]}
            >
              <SymbolView
                name={flashIcon}
                size={17}
                tintColor={
                  (mode === "video" && torch) || (mode === "picture" && flash === "on")
                    ? "#000000"
                    : "#FFFFFF"
                }
                type="monochrome"
              />
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Bottom Camera Controls */}
      <View
        pointerEvents="box-none"
        style={[
          styles.bottomBar,
          {
            paddingBottom: Math.max(insets.bottom, 16) + 8,
            paddingHorizontal: Math.max(insets.left, insets.right, 20),
          },
        ]}
      >
        {/* Zoom Pills */}
        {mountError === null && facing === "back" ? (
          <View style={styles.zoomBar}>
            {ZOOM_PRESETS.map((preset) => {
              const active = Math.abs(zoom - preset.value) < 0.05;
              return (
                <Pressable
                  key={preset.label}
                  accessibilityRole="button"
                  accessibilityLabel={`Zoom ${preset.label}`}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setZoom(preset.value);
                  }}
                  style={[styles.zoomButton, active ? styles.zoomButtonActive : null]}
                >
                  <AppText
                    className={
                      active
                        ? "text-[12px] font-bold text-[#FFCC00]"
                        : "text-[12px] font-semibold text-white"
                    }
                  >
                    {preset.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {/* Mode Switcher */}
        {!recording ? (
          <View style={styles.modeSwitch}>
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: mode === "picture" }}
              onPress={() => switchMode("picture")}
              style={[styles.modePill, mode === "picture" ? styles.modePillActive : null]}
            >
              <AppText
                className={
                  mode === "picture"
                    ? "text-[13px] font-semibold text-black"
                    : "text-[13px] font-medium text-white/80"
                }
              >
                Photo
              </AppText>
            </Pressable>
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: mode === "video" }}
              onPress={() => switchMode("video")}
              style={[styles.modePill, mode === "video" ? styles.modePillActive : null]}
            >
              <AppText
                className={
                  mode === "video"
                    ? "text-[13px] font-semibold text-black"
                    : "text-[13px] font-medium text-white/80"
                }
              >
                Video
              </AppText>
            </Pressable>
          </View>
        ) : null}

        {/* Shutter Row */}
        <View style={styles.shutterRow}>
          <View style={styles.sideSlot}>
            {recording && canTogglePause ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={recordingPaused ? "Resume recording" : "Pause recording"}
                onPress={() => void handleTogglePause()}
                style={styles.sideActionButton}
              >
                <SymbolView
                  name={recordingPaused ? "play" : "pause"}
                  size={20}
                  tintColor="#FFFFFF"
                  type="monochrome"
                />
              </Pressable>
            ) : null}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              mode === "picture" ? "Take photo" : recording ? "Stop recording" : "Start recording"
            }
            disabled={!cameraReady || mountError !== null || capturing}
            onPress={() => {
              if (mode === "picture") void takePhoto();
              else void startOrStopRecording();
            }}
            style={styles.shutterOuter}
          >
            <Animated.View
              style={[
                styles.shutterInner,
                mode === "video" ? styles.shutterInnerVideo : styles.shutterInnerPhoto,
                shutterInnerStyle,
              ]}
            />
          </Pressable>

          <View style={styles.sideSlot}>
            {!recording ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Flip camera"
                onPress={flipFacing}
                style={styles.sideActionButton}
              >
                <SymbolView
                  name={{ ios: "arrow.triangle.2.circlepath.camera", android: "visibility" }}
                  size={21}
                  tintColor="#FFFFFF"
                  type="monochrome"
                />
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </View>
  );
}

function VideoReview(props: {
  readonly uri: string;
  readonly durationSec: number;
  readonly fileSizeBytes: number | null;
  readonly onRetake: () => void;
  readonly onConfirm: (asset: ImagePickerAsset) => Promise<void> | void;
}) {
  const insets = useSafeAreaInsets();
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [measuredBytes, setMeasuredBytes] = useState<number | null>(props.fileSizeBytes);

  const player = useVideoPlayer(props.uri, (instance) => {
    instance.loop = true;
    instance.muted = false;
    instance.play();
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Read the recorded file's exact size once for the review badge.
  useEffect(() => {
    let live = true;
    void measureFileSize(props.uri).then((size) => {
      if (live && size !== null) setMeasuredBytes(size);
    });
    return () => {
      live = false;
    };
  }, [props.uri]);

  const togglePlay = () => {
    if (playing) {
      player.pause();
      setPlaying(false);
    } else {
      player.play();
      setPlaying(true);
    }
  };

  const toggleMute = () => {
    void Haptics.selectionAsync();
    const next = !muted;
    applyPlayerMute(player, next);
    setMuted(next);
  };

  const handleConfirm = async () => {
    if (saving) return;
    setSaving(true);
    player.pause();
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const asset = await buildPlacelessVideoAsset(props.uri, props.durationSec, measuredBytes);
      await props.onConfirm(asset);
    } catch (error: unknown) {
      setSaving(false);
      Alert.alert(
        "Couldn't add video",
        error instanceof Error ? error.message : "Try recording again.",
      );
    }
  };

  return (
    <View style={styles.root}>
      <Pressable style={styles.viewfinder} onPress={togglePlay}>
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          nativeControls={false}
        />
        {!playing ? (
          <View pointerEvents="none" style={styles.playOverlay}>
            <SymbolView name="play" size={30} tintColor="#FFFFFF" type="monochrome" />
          </View>
        ) : null}
      </Pressable>

      <View
        style={[
          styles.topBar,
          {
            paddingTop: Math.max(insets.top, 12) + 4,
            paddingHorizontal: Math.max(insets.left, insets.right, 16),
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          disabled={saving}
          onPress={props.onRetake}
          style={styles.pillButton}
        >
          <AppText className="text-[15px] font-medium text-white">Retake</AppText>
        </Pressable>

        <View style={styles.metaBadge}>
          <AppText className="text-[13px] font-semibold text-white">
            {measuredBytes !== null && measuredBytes > 0
              ? `${formatSeconds(props.durationSec)} · ${formatMegabytes(measuredBytes)}`
              : formatSeconds(props.durationSec)}
          </AppText>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={muted ? "Unmute preview" : "Mute preview"}
          onPress={toggleMute}
          style={styles.circleButton}
        >
          <SymbolView
            name={
              muted
                ? { ios: "speaker.slash.fill", android: "remove" }
                : { ios: "speaker.wave.2.fill", android: "visibility" }
            }
            size={17}
            tintColor="#FFFFFF"
            type="monochrome"
          />
        </Pressable>
      </View>

      <View
        style={[
          styles.reviewFooter,
          {
            paddingBottom: Math.max(insets.bottom, 16) + 8,
            paddingHorizontal: Math.max(insets.left, insets.right, 20),
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          disabled={saving}
          onPress={() => void handleConfirm()}
          style={styles.addVideoButton}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#000000" />
          ) : (
            <AppText className="text-[16px] font-semibold text-black">Add Video</AppText>
          )}
        </Pressable>
      </View>
    </View>
  );
}

function formatSeconds(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(whole / 60);
  const secs = String(whole % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function formatMegabytes(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 10 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#000000",
  },
  viewfinder: {
    flex: 1,
    backgroundColor: "#000000",
    overflow: "hidden",
  },
  shutterFlashOverlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "#FFFFFF",
  },
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  topRightGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  circleButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.48)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255, 255, 255, 0.2)",
  },
  circleButtonActive: {
    backgroundColor: "#FFCC00",
    borderColor: "#FFCC00",
  },
  circleButtonMuted: {
    borderColor: "rgba(255, 204, 0, 0.55)",
  },
  hidden: {
    opacity: 0,
  },
  pillButton: {
    height: 38,
    paddingHorizontal: 16,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.52)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255, 255, 255, 0.2)",
  },
  recordingBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(0, 0, 0, 0.62)",
  },
  recordingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#FF3B30",
  },
  recordingDotPaused: {
    backgroundColor: "#FFCC00",
  },
  metaBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(0, 0, 0, 0.56)",
  },
  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    gap: 14,
  },
  zoomBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    padding: 4,
    borderRadius: 999,
    backgroundColor: "rgba(0, 0, 0, 0.46)",
  },
  zoomButton: {
    width: 34,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  zoomButtonActive: {
    backgroundColor: "rgba(255, 255, 255, 0.16)",
  },
  modeSwitch: {
    flexDirection: "row",
    alignItems: "center",
    padding: 3,
    borderRadius: 999,
    backgroundColor: "rgba(0, 0, 0, 0.54)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255, 255, 255, 0.18)",
  },
  modePill: {
    paddingHorizontal: 18,
    paddingVertical: 7,
    borderRadius: 999,
  },
  modePillActive: {
    backgroundColor: "#FFFFFF",
  },
  shutterRow: {
    width: "100%",
    maxWidth: 340,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sideSlot: {
    width: 56,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
  },
  sideActionButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.52)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255, 255, 255, 0.22)",
  },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.22)",
  },
  shutterInner: {
    width: 62,
    height: 62,
  },
  shutterInnerPhoto: {
    backgroundColor: "#FFFFFF",
  },
  shutterInnerVideo: {
    backgroundColor: "#FF3B30",
  },
  playOverlay: {
    position: "absolute",
    top: "50%",
    left: "50%",
    marginLeft: -34,
    marginTop: -34,
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "rgba(0, 0, 0, 0.58)",
    alignItems: "center",
    justifyContent: "center",
  },
  reviewFooter: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
  },
  addVideoButton: {
    height: 48,
    minWidth: 180,
    paddingHorizontal: 28,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  permissionScreen: {
    flex: 1,
    backgroundColor: "#0A0A0C",
    paddingHorizontal: 24,
  },
  permissionHeader: {
    flexDirection: "row",
    justifyContent: "flex-start",
  },
  permissionCard: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  unavailableCard: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  primaryLightPill: {
    height: 44,
    paddingHorizontal: 22,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
});
