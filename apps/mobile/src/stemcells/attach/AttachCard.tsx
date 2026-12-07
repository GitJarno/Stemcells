// Add to Chat: the newest photos and videos, camera first; a tap picks one in order, a second lets
// it go; "Add N" hands them to T3's picking (`staged.ts`), "Originals" sends them as shot
// (`originals.ts`). Every action stands at the top: react-native-screens can lay the card out
// taller than the sheet shows, which once hid a bar at its foot; the top always shows.

import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import type * as ImagePicker from "expo-image-picker";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Alert,
  Linking,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { LegendList } from "@legendapp/list/react-native";
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { FormSheet } from "react-native-screens";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useResolveClassNames } from "uniwind";

import { AppText, formSheetDetents, IconButton, SymbolView } from "../upstream/attach";
import {
  type Access,
  accessTo,
  chooseMore,
  forgetCopies,
  onLibraryChange,
  originalOf,
  type Shot,
  shotOf,
  shotsFrom,
} from "./library";
import { GO, numberOf, READ_AT_ONCE, toggle } from "./picks";
import { pickingThese } from "./staged";

/** Photos and videos asked of the library at a time. */
const PAGE = 90;
/** The squares' hairline. */
const GAP = 2;
/** How long the Add pill says the cap after a refused tap, ms. */
const SAYS_CAP_FOR = 1600;
const CAP = `Up to ${GO} at a time`;
/** Part height, then the whole screen. */
const DETENTS = formSheetDetents(0.62);

/**
 * What the last card showed: the access the person gave and the newest page.
 * The card opens on them and asks the library again behind them, so its
 * photos are there as it comes up rather than popping in after it.
 */
const lastSeen: {
  access: Access | null;
  shots: readonly Shot[];
} = { access: null, shots: [] };

type Tile =
  | { readonly kind: "camera" }
  | { readonly kind: "more" }
  | { readonly kind: "shot"; readonly shot: Shot };

/** Delay after FormSheet's onDidDisappear so UIKit finishes dismissal before presenting a new modal/picker, ms. */
const AFTER_DISAPPEAR_MS = 40;
/** Fallback flush if UIKit ever skips onDidDisappear after programmatic dismissal, ms. */
const FALLBACK_DISMISS_MS = 450;

export function AttachCard(props: {
  readonly open: boolean;
  /** The card goes down, by a tap or a swipe. */
  readonly onClose: () => void;
  readonly supportsFiles: boolean;
  /** T3's photo picking: the staged photos, else the system's picker. */
  readonly onPickMedia: () => Promise<void>;
  readonly onPickFiles: () => Promise<void>;
  /** Opens the full-screen Camera Studio (photo + video + immediate photo markup). */
  readonly onOpenCamera: () => void;
  /** Opens the full-screen Photo Markup Studio on picked assets before attaching. */
  readonly onOpenMarkup: (assets: readonly ImagePicker.ImagePickerAsset[]) => void;
}) {
  const sheet = useResolveClassNames("bg-sheet");
  // What to do once the card is down: UIKit presents nothing over a sheet still leaving.
  const after = useRef<(() => Promise<void>) | null>(null);
  const flushTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [shown, setShown] = useState(false);
  if (props.open && !shown) setShown(true);

  const flushAfter = useEffectEvent(() => {
    clearTimeout(flushTimer.current);
    flushTimer.current = undefined;
    const then = after.current;
    after.current = null;
    if (then === null) return;
    then().catch((error: unknown) =>
      Alert.alert("Couldn't add that", error instanceof Error ? error.message : "Try again."),
    );
  });

  const leave = (then: () => Promise<void>) => {
    after.current = then;
    props.onClose();
  };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Guarantee deferred actions still run if UIKit omits onDidDisappear after closing the sheet.
  useEffect(() => {
    if (props.open) {
      clearTimeout(flushTimer.current);
      flushTimer.current = undefined;
      return;
    }
    if (after.current === null) return;
    flushTimer.current = setTimeout(() => {
      setShown(false);
      flushAfter();
    }, FALLBACK_DISMISS_MS);
    return () => {
      clearTimeout(flushTimer.current);
      flushTimer.current = undefined;
    };
  }, [props.open]);

  return (
    <FormSheet
      isOpen={props.open}
      detents={DETENTS}
      prefersGrabberVisible
      nativeContainerStyle={sheet}
      onNativeDismiss={props.onClose}
      onDidDisappear={() => {
        // A sheet of the system's over the card (Choose more) can report it gone while it stays.
        if (props.open) return;
        setShown(false);
        clearTimeout(flushTimer.current);
        flushTimer.current = setTimeout(flushAfter, AFTER_DISAPPEAR_MS);
      }}
    >
      {shown ? <Card {...props} leave={leave} /> : null}
    </FormSheet>
  );
}

function Card(props: {
  readonly onClose: () => void;
  readonly supportsFiles: boolean;
  readonly onPickMedia: () => Promise<void>;
  readonly onPickFiles: () => Promise<void>;
  readonly onOpenCamera: () => void;
  readonly onOpenMarkup: (assets: readonly ImagePicker.ImagePickerAsset[]) => void;
  readonly leave: (then: () => Promise<void>) => void;
}) {
  const insets = useSafeAreaInsets();
  const [access, setAccess] = useState<Access | null>(lastSeen.access);
  const [shots, setShots] = useState<readonly Shot[]>(lastSeen.shots);
  const [more, setMore] = useState(true);
  const [picks, setPicks] = useState<readonly string[]>([]);
  // The sheet is the window's width on a phone: its first frame lays out at
  // that, until its own layout says otherwise.
  const window = useWindowDimensions();
  const [width, setWidth] = useState(window.width);
  const [sayingCap, setSayingCap] = useState(false);
  const loading = useRef(false);
  const capTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const shake = useSharedValue(0);
  const reduced = useReducedMotion();

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Ask for photo access and load the newest page once; drop late answers and the cap timer on unmount.
  useEffect(() => {
    let live = true;
    void (async () => {
      const granted = await accessTo(true);
      lastSeen.access = granted;
      if (!live) return;
      setAccess(granted);
      if (granted !== "all" && granted !== "limited") {
        lastSeen.shots = [];
        setShots([]);
        return;
      }
      const page = await shotsFrom(0, PAGE);
      lastSeen.shots = page;
      if (!live) return;
      setShots(page);
      setMore(page.length === PAGE);
    })();
    return () => {
      live = false;
      clearTimeout(capTimer.current);
    };
  }, []);
  // New photos, or more chosen under limited access: the newest page again.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Subscribe to photo library changes and unsubscribe on unmount.
  useEffect(
    () =>
      onLibraryChange(() => {
        void shotsFrom(0, PAGE).then((page) => {
          lastSeen.shots = page;
          setShots(page);
          setMore(page.length === PAGE);
        });
      }),
    [],
  );

  /** The library's photos and videos from `from` on, after those shown. */
  const load = async (from: number) => {
    if (loading.current) return;
    loading.current = true;
    // `.finally`, not `try`: React Compiler can't compile a `try` without a `catch`.
    const page = await shotsFrom(from, PAGE).finally(() => {
      loading.current = false;
    });
    // One arriving meanwhile shifts the pages, so one may come again.
    setShots((shown) => {
      const known = new Set(shown.map((shot) => shot.id));
      return [...shown, ...page.filter((shot) => !known.has(shot.id))];
    });
    setMore(page.length === PAGE);
  };

  const readPicked = async (picked: readonly string[], asShot: boolean) => {
    const read: PromiseSettledResult<ImagePicker.ImagePickerAsset>[] = [];
    for (let at = 0; at < picked.length; at += READ_AT_ONCE) {
      const some = picked.slice(at, at + READ_AT_ONCE);
      read.push(
        ...(await Promise.allSettled(some.map((id) => (asShot ? originalOf : shotOf)(id)))),
      );
    }
    const assets = read.flatMap((shot) => (shot.status === "fulfilled" ? [shot.value] : []));
    if (assets.length < picked.length) {
      Alert.alert("Couldn't add them all", "One or more couldn't be read from the library.");
    }
    return assets;
  };

  const add = async (picked: readonly string[], asShot: boolean) => {
    if (picked.length === 0) return;
    const assets = await readPicked(picked, asShot);
    if (assets.length > 0) {
      await pickingThese(assets, props.onPickMedia, asShot).finally(() => void forgetCopies());
    }
  };
  const thenAdd = (door: () => Promise<void>, asShot = false) => {
    const picked = picks;
    props.leave(async () => {
      await add(picked, asShot);
      await door();
    });
  };
  const markupPicked = (pickedIds: readonly string[]) => {
    if (pickedIds.length === 0) return;
    props.leave(async () => {
      const assets = await readPicked(pickedIds, false);
      if (assets.some((asset) => asset.type === "image")) {
        props.onOpenMarkup(assets);
      } else if (assets.length > 0) {
        await pickingThese(assets, props.onPickMedia, false).finally(() => void forgetCopies());
      }
    });
  };

  const sees = access === "all" || access === "limited";
  const shotsById = new Map(shots.map((shot) => [shot.id, shot]));
  const hasPickedPhoto = picks.some((id) => shotsById.get(id)?.videoMs === null);
  const tiles: Tile[] = [
    { kind: "camera" },
    ...(access === "limited" ? [{ kind: "more" } as const] : []),
    ...shots.map((shot) => ({ kind: "shot", shot }) as const),
  ];
  const size = width > 0 ? (width - 2 * GAP) / 3 : 0;
  const full = picks.length >= GO;

  /** A tap on a dimmed photo: the Add pill shakes its head and the title says the cap for a moment. */
  const refuse = () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    AccessibilityInfo.announceForAccessibility(CAP);
    if (!reduced) {
      shake.set(withSequence(...[6, -6, 4, -4, 0].map((x) => withTiming(x, { duration: 60 }))));
    }
    setSayingCap(true);
    clearTimeout(capTimer.current);
    capTimer.current = setTimeout(() => setSayingCap(false), SAYS_CAP_FOR);
  };
  const tap = (id: string) => {
    const next = toggle(picks, id);
    if (next.toggled === "full") return refuse();
    void Haptics.selectionAsync();
    setPicks(next.picks);
  };

  return (
    <View
      className="flex-1 bg-sheet"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      <View className="flex-row items-center gap-2 px-3 pb-2 pt-4">
        <IconButton
          variant="tonal"
          icon="xmark"
          accessibilityLabel="Close"
          onPress={props.onClose}
        />
        <AppText
          className="flex-1 text-center text-[17px] font-semibold text-foreground"
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {sayingCap ? CAP : access === "none" ? "Photos" : "Recents"}
        </AppText>
        {props.supportsFiles && picks.length === 0 ? (
          <IconButton
            variant="tonal"
            icon="folder"
            accessibilityLabel="Files"
            onPress={() => thenAdd(props.onPickFiles)}
          />
        ) : null}
        {picks.length === 0 ? (
          <IconButton
            variant="tonal"
            icon="magnifyingglass"
            accessibilityLabel="All photos"
            onPress={() => thenAdd(props.onPickMedia)}
          />
        ) : (
          <>
            {hasPickedPhoto ? (
              <IconButton
                variant="tonal"
                icon="pencil"
                accessibilityLabel="Mark up"
                onPress={() => {
                  void Haptics.selectionAsync();
                  markupPicked(picks);
                }}
              />
            ) : null}
            <OriginalsPill onPress={() => thenAdd(async () => {}, true)} />
            <AddPill
              picks={picks.length}
              sayingCap={sayingCap}
              shake={shake}
              onPress={() => thenAdd(async () => {})}
            />
          </>
        )}
      </View>
      {size > 0 ? (
        // oxlint-disable-next-line t3code/require-registered-list-scroll -- the grid scrolls inside a form sheet, which has no header to register with.
        <LegendList
          data={tiles}
          numColumns={3}
          keyExtractor={(tile) => (tile.kind === "shot" ? tile.shot.id : tile.kind)}
          columnWrapperStyle={{ gap: GAP }}
          ItemSeparatorComponent={Hairline}
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
          estimatedItemSize={size}
          extraData={{ picks, full, size }}
          onEndReachedThreshold={1.5}
          onEndReached={() => {
            if (sees && more) void load(shots.length);
          }}
          ListFooterComponent={access === "none" ? <NoAccess /> : undefined}
          renderItem={({ item }) =>
            item.kind === "camera" ? (
              <Door
                size={size}
                symbol="camera"
                title="Camera"
                onPress={() =>
                  thenAdd(async () => {
                    props.onOpenCamera();
                  })
                }
              />
            ) : item.kind === "more" ? (
              <Door
                size={size}
                symbol="plus"
                title="Choose more"
                onPress={() => void chooseMore()}
              />
            ) : (
              <ShotTile
                shot={item.shot}
                size={size}
                number={numberOf(picks, item.shot.id)}
                dimmed={full}
                onPress={() => tap(item.shot.id)}
                onLongPress={
                  item.shot.videoMs === null
                    ? () => {
                        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        markupPicked([item.shot.id]);
                      }
                    : undefined
                }
              />
            )
          }
        />
      ) : null}
    </View>
  );
}

function Hairline() {
  return <View style={{ height: GAP }} />;
}

/** A door on the grid (the camera; "Choose more" under limited access): a square, its symbol over its word. */
function Door(props: {
  readonly size: number;
  readonly symbol: "camera" | "plus";
  readonly title: string;
  readonly onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.title}
      onPress={props.onPress}
      className="items-center justify-center gap-2 bg-card active:opacity-70"
      style={{ width: props.size, height: props.size }}
    >
      <SymbolView
        name={props.symbol}
        size={26}
        weight="light"
        tintColorClassName="accent-foreground"
      />
      <AppText className="text-[13px] font-medium text-foreground" numberOfLines={1}>
        {props.title}
      </AppText>
    </Pressable>
  );
}

/** One photo or video: its picture, square, from the library at the size it's drawn (kept in memory only), its ring, and a video's length. */
function ShotTile(props: {
  readonly shot: Shot;
  readonly size: number;
  readonly number: number | undefined;
  /** The go is full and this one isn't in it. */
  readonly dimmed: boolean;
  readonly onPress: () => void;
  readonly onLongPress?: () => void;
}) {
  const { id, videoMs } = props.shot;
  const picked = props.number !== undefined;
  const dimmed = props.dimmed && !picked;
  const length = videoMs === null ? null : lengthOf(videoMs);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={length === null ? "Photo" : `Video, ${length}`}
      accessibilityState={{ selected: picked }}
      accessibilityValue={picked ? { text: `Picked, ${props.number}` } : undefined}
      accessibilityHint={
        dimmed ? CAP : length === null ? "Hold to mark up before adding" : undefined
      }
      onPress={props.onPress}
      onLongPress={props.onLongPress}
      delayLongPress={280}
      className="bg-card active:opacity-70"
      style={{ width: props.size, height: props.size, opacity: dimmed ? 0.4 : 1 }}
    >
      <Image
        source={{ uri: id }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        recyclingKey={id}
        cachePolicy="memory"
        transition={120}
      />
      {picked ? <View className="absolute inset-0 bg-black/25" /> : null}
      {length === null ? null : (
        <AppText
          className="absolute bottom-1.5 right-2 text-[12px] font-semibold text-white"
          style={styles.length}
        >
          {length}
        </AppText>
      )}
      <View
        className={
          picked
            ? "absolute right-2 top-2 size-6 items-center justify-center rounded-full bg-primary"
            : "absolute right-2 top-2 size-6 rounded-full border-[1.5px] border-white/90 bg-black/10"
        }
      >
        {picked ? (
          <AppText className="text-[13px] font-semibold text-primary-foreground">
            {props.number}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

/** "Add N", in the top row where the magnifier stood: a refused tap shakes it. */
function AddPill(props: {
  readonly picks: number;
  readonly sayingCap: boolean;
  readonly shake: SharedValue<number>;
  readonly onPress: () => void;
}) {
  const { shake } = props;
  const shaking = useAnimatedStyle(() => ({ transform: [{ translateX: shake.get() }] }));
  return (
    <Animated.View style={shaking}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Add ${props.picks}`}
        accessibilityValue={props.sayingCap ? { text: CAP } : undefined}
        onPress={props.onPress}
        className="h-12 min-w-24 items-center justify-center rounded-full bg-primary px-5 active:opacity-80"
      >
        <AppText className="text-[17px] font-semibold text-primary-foreground" numberOfLines={1}>
          {`Add ${props.picks}`}
        </AppText>
      </Pressable>
    </Animated.View>
  );
}

/**
 * "Originals", left of "Add N": the picks as shot, full size, with where they were taken
 * (`originals.ts`), where Add sends them smaller and without it.
 */
function OriginalsPill(props: { readonly onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Originals"
      accessibilityHint="Adds them full size, as shot, with where they were taken"
      onPress={props.onPress}
      className="h-12 items-center justify-center rounded-full bg-card px-4 active:opacity-70"
    >
      <AppText className="text-[17px] font-semibold text-foreground" numberOfLines={1}>
        Originals
      </AppText>
    </Pressable>
  );
}

/** Photos are off: the card says so and where to turn them on; the magnifier still reaches every photo. */
function NoAccess() {
  return (
    <View className="mx-4 mt-6 gap-1 rounded-2xl bg-card p-5">
      <AppText className="text-[15px] font-medium text-foreground">
        Photos are off for this app
      </AppText>
      <AppText className="text-[13px] text-foreground-muted">
        The magnifier still reaches every photo, or turn access on in Settings.
      </AppText>
      <Pressable
        accessibilityRole="link"
        onPress={() => void Linking.openSettings()}
        className="mt-2 self-start active:opacity-70"
      >
        <AppText className="text-[15px] font-medium text-primary">Open Settings</AppText>
      </Pressable>
    </View>
  );
}

/** A video's length as Photos shows it: 0:42, 12:05, 1:02:03. */
function lengthOf(ms: number): string {
  const all = Math.round(ms / 1000);
  const seconds = String(all % 60).padStart(2, "0");
  const minutes = Math.floor(all / 60) % 60;
  const hours = Math.floor(all / 3600);
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${minutes}:${seconds}`;
}

const styles = StyleSheet.create({
  // Legible over any picture, as Photos sets it.
  length: {
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowRadius: 3,
    textShadowOffset: { width: 0, height: 0 },
  },
});
