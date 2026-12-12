// Aski's button: a tap swaps the chat in front with Aski through it, as down a pipe; held, it
// offers a fresh Aski, a new Cell, and the next Cell that asks. On the Duo's side rail it stands
// over the rail's tabs on every screen; elsewhere in a chat's dock (`dock/askiDock.ts`) or over
// the home's search field. Mounted once (`Stack.tsx`, `stemcells/seams/mobile.md`).

import * as Haptics from "expo-haptics";
import * as Linking from "expo-linking";
import { AppState, Keyboard, Platform, Pressable, useWindowDimensions, View } from "react-native";
import { Fragment, use, useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import Animated, { Easing, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FullWindowOverlay } from "react-native-screens";
import { useResolveClassNames } from "uniwind";

import {
  ASKI_ENSURE_PATH,
  ASKI_FRESH_PATH,
  isShowTool,
  mayShow,
  showOfInput,
  type AskiShow,
} from "../../../../../stemcells/aski/show.ts";
import { placeOf } from "../../../../../stemcells/settings/places.ts";
import { ASKI_BUTTON } from "../../../../../stemcells/words/aski.ts";
import { ThreadCell } from "../cell/ThreadCell";
import { DockItemSize, dockKey, useDockAski, useHasDock } from "../dock/askiDock";
import { useMinute } from "../home/state";
import { inTab } from "../home/tabs";
import { answering } from "../line/answer";
import { lineOf, nextAskOf } from "../line/line";
import { useReadings } from "../line/readings";
import { askiStandsIn } from "../home/copies";
import { usePlansShown } from "../limits/sheet";
import { useMachinesShown } from "../machines/sheet";
import { PHONE_PAGES } from "../chat/placeLinks";
import { askMachine } from "../upstream/machines";
import {
  GlassSurface,
  Menu,
  Dialog,
  SymbolView,
  useNativeLayoutMetrics,
  useStartNewCell,
  useToolCalls,
  useWorkspaceEnvironments,
} from "../upstream/askiTurn";
import {
  readThreadShell,
  useThreadShellsSelected,
  type EnvironmentThreadShell,
} from "../upstream/cells";
import { useHomeThreadSelection, useShowHome } from "../upstream/home";
import { startOpeningEnvironmentThread } from "../upstream/opening";
import { AskiFigure } from "./AskiFigure";
import { carry } from "./carried";
import {
  answeredSince,
  askStage,
  backTo,
  faceOf,
  isAski,
  rememberBack,
  sawAski,
  turnFrom,
  useBack,
  useSeenAt,
  whereOf,
  type Where,
} from "./turn";
import { keyboardShows } from "./keyboard";
import { standing } from "./plan/standing";
import { PIPE } from "./pipe";
import { askiPlace, askiStands, railHolds, useRail, useRailAski } from "./rail";
import { arrivedAt, beginTurn, keyOf, turning, usePipeStyle, useTurn } from "./turning";
import { askiByMachine, ensureTarget, noteServerAski, useServerAski } from "./chat";
import { useAskiChat, useScratchProjectKeys } from "./useAskiChat";

/** The button, points across. */
const SIZE = 52;
/** Over the composer's pill (or the home's search field) and its gap. */
const OVER_COMPOSER = 76;
const SIDE = 16;

/** Each show is acted on once, however often its chat's items come round. */
const shown = new Set<string>();

/**
 * Over the composer: on iOS a layer over the whole window, which stays mounted, so a sheet or a
 * modal presented later still comes up over it. On the rail the button is laid in the workspace's
 * own tree instead, over the native columns, which RNS keeps inside its split's view: UIKit finds
 * no view controller for a layer on the window itself, so the held menu never opened there.
 */
const Above = Platform.OS === "ios" ? FullWindowOverlay : Fragment;

export function AskiButton(props: { readonly pathname: string; readonly routeName?: string }) {
  const here = whereOf(props.routeName, props.pathname);
  const metrics = useNativeLayoutMetrics();
  const stands = askiStands(here, metrics, SIZE);
  const railed = railHolds(metrics, SIZE);
  const Layer = railed ? Fragment : Above;
  const environmentId = here?.kind === "cell" ? here.environmentId : null;
  const aski = useAskiChat(environmentId);
  const machines = useWorkspaceEnvironments();
  const targetEnvId = aski === null ? ensureTarget(environmentId, machines) : null;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Ask once when the machine connects, and again if it reconnects without Aski.
  useEffect(() => {
    if (targetEnvId === null) return;
    let current = true;
    void askMachine(targetEnvId, ASKI_ENSURE_PATH, { method: "POST" })
      .then(async (answer) => {
        if (answer?.ok !== true) return;
        const body = (await answer.json()) as { threadId?: unknown };
        if (current && typeof body.threadId === "string")
          noteServerAski(targetEnvId, body.threadId);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [targetEnvId]);
  const keyboardUp = useKeyboardUp();
  // The layer stands over a sheet too, where the button would cover what the sheet lists.
  const plansShown = usePlansShown();
  const machinesShown = useMachinesShown();
  const underSheet = plansShown || machinesShown;
  const shows = stands && aski !== null && !keyboardUp && !underSheet;
  // Over a chat, where no rail holds it, it stands in the chat's dock, drawn there.
  const dockOf = !railed && here?.kind === "cell" ? dockKey(here) : null;
  const dock = useHasDock(shows ? dockOf : null) ? dockOf : null;
  const button = shows ? <Button here={here} aski={aski} /> : null;
  useDockAski(dock === null || button === null ? null : { key: dock, button });
  return <Layer>{dock === null ? button : null}</Layer>;
}

function Button(props: {
  /** Null on the rail's screens with no place to turn from: a tap there opens Aski, and the house comes back home. */
  readonly here: Where | null;
  readonly aski: EnvironmentThreadShell;
}) {
  const { here } = props;
  const aski = { environmentId: props.aski.environmentId, threadId: props.aski.id };
  const inAski = isAski(here, aski);
  const back = useBack();
  const seenAt = useSeenAt();
  const openChat = useHomeThreadSelection();
  const showHome = useShowHome();
  const startNewCell = useStartNewCell();
  const ink = useResolveClassNames("text-foreground").color;
  const ground = useResolveClassNames("bg-card").backgroundColor;
  const readings = useReadings();
  const reports = useServerAski();
  const scratch = useScratchProjectKeys();
  const now = useMinute();
  const { answered } = useSyncExternalStore(answering.subscribe, answering.read);
  // A string keeps unrelated shell updates from redrawing the button.
  const waiting = useThreadShellsSelected((threads) => {
    const own = askiByMachine(threads, scratch, reports);
    const cells = threads.filter(
      (thread) =>
        thread.archivedAt === null &&
        thread.deletedAt === null &&
        thread.lineage.relationshipToParent !== "subagent" &&
        own.get(thread.environmentId) !== thread &&
        !reports.get(thread.environmentId)?.past.includes(thread.id),
    );
    const next = nextAskOf(
      lineOf(cells, readings, now, answered, (cell) => ({
        stage: inTab(cell, "input", now) ? "needs-you" : "done",
        since: null,
      })),
    );
    return next === null ? "" : `${next.count}\n${next.first.environmentId}\n${next.first.id}`;
  });
  const [waitingCount, nextEnvironmentId, nextThreadId] = waiting.split("\n");
  const next =
    nextEnvironmentId === undefined || nextThreadId === undefined
      ? undefined
      : { environmentId: nextEnvironmentId, id: nextThreadId };
  const dot = !inAski && answeredSince(props.aski.latestRun, seenAt);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- marks Aski seen in the button's store while its chat stands in front, and as it's left
  useEffect(() => {
    if (!inAski) return;
    sawAski(Date.now());
    return () => sawAski(Date.now());
  }, [inAski]);

  const backTitle = useThreadShellsSelected((threads) =>
    back?.kind === "cell"
      ? (threads.find(
          (thread) => thread.environmentId === back.environmentId && thread.id === back.threadId,
        )?.title ?? null)
      : null,
  );
  const playing = useTurn();
  const face = faceOf(inAski, back, playing?.phase === "dive" ? playing : null);
  const faceShell = useThreadShellsSelected((threads) =>
    face?.kind === "cell"
      ? (threads.find(
          (thread) => thread.environmentId === face.environmentId && thread.id === face.threadId,
        ) ?? null)
      : null,
  );
  const onPipe = usePipeStyle(
    playing === null ? "still" : playing.phase === "dive" ? "leaving" : "arriving",
    PIPE.stagger,
  );
  const front = keyOf(here);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- tells the turn playing that the screen it goes to is in front, which only the route says
  useLayoutEffect(() => arrivedAt(front), [front]);

  const go = (where: Where) => {
    if (where.kind === "home") showHome();
    else openChat({ environmentId: where.environmentId, id: where.threadId });
  };

  const prewarmTarget = () => {
    const target = turnFrom(here, aski, backTo()).go;
    if (target.kind === "cell") {
      startOpeningEnvironmentThread(target.environmentId, target.threadId);
    }
  };

  const turn = () => {
    if (turning()) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const next = turnFrom(here, aski, backTo());
    // Start loading the destination chat immediately so it fetches while the button dives.
    if (next.go.kind === "cell") {
      startOpeningEnvironmentThread(next.go.environmentId, next.go.threadId);
    }
    // From a Cell, Aski is told which; from the home, none.
    if (!inAski) carry(aski, here?.kind === "cell" ? here : null);
    const leave = () => {
      rememberBack(next.back);
      go(next.go);
    };
    // Chat to chat, the screen stays: its feed fades, and the chat turns once the figures are in
    // the pipe, so the stall of loading it falls where nothing moves. To or from the home the
    // screens slide at the tap, and only the button's figure goes through.
    const swap = here?.kind === "cell" && next.go.kind === "cell";
    beginTurn(
      { from: keyOf(here), to: keyOf(next.go), swap, face },
      {
        dived: () => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
          if (swap) leave();
        },
        out: () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
      },
    );
    if (!swap) leave();
  };

  const show = (what: AskiShow) => {
    if (what.kind === "cell") {
      const cell = readThreadShell(what.environmentId, what.threadId);
      if (cell === undefined) return;
      rememberBack(null);
      openChat({ environmentId: cell.environmentId, id: cell.id });
    } else if (what.kind === "settings") {
      const place = placeOf(what.place);
      const page = place === null ? undefined : PHONE_PAGES[place.page];
      if (page !== undefined) void Linking.openURL(Linking.createURL(page));
    } else {
      rememberBack(null);
      showHome();
      askStage(what.stage);
    }
  };

  const calls = useToolCalls(inAski ? aski : null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- turns this device to what Aski shows, as its call completes in Aski's chat in front
  useEffect(() => {
    for (const call of calls) {
      if (!isShowTool(call.toolName) || call.status !== "completed" || call.completedAt === null)
        continue;
      if (shown.has(call.id)) continue;
      shown.add(call.id);
      const what = showOfInput(call.input, aski.environmentId);
      if (what === null) continue;
      const now = Date.now();
      // On the phone, the app in front is the person at it: it locks in a pocket.
      const active = AppState.currentState === "active";
      const event = { id: call.id, at: call.completedAt, show: what };
      if (mayShow(event, { askiInFront: true, visible: active, lastTouchAt: now, now })) show(what);
    }
  });

  const fresh = async () => {
    const answer = await askMachine(aski.environmentId, ASKI_FRESH_PATH, { method: "POST" }).catch(
      () => null,
    );
    const body = answer?.ok === true ? ((await answer.json()) as { threadId?: unknown }) : null;
    if (typeof body?.threadId !== "string") {
      Dialog.alert(ASKI_BUTTON.freshFailed);
      return;
    }
    noteServerAski(aski.environmentId, body.threadId, [aski.threadId]);
    rememberBack(inAski ? backTo() : here);
    openChat({ environmentId: aski.environmentId, id: body.threadId });
  };

  const actions = [
    {
      id: "fresh",
      title: ASKI_BUTTON.menu.fresh,
      subtitle: ASKI_BUTTON.menu.freshHint,
      image: "arrow.counterclockwise",
    },
    { id: "cell", title: ASKI_BUTTON.menu.cell, image: "square.and.pencil" },
    ...(next === undefined
      ? []
      : [
          {
            id: "input",
            title: ASKI_BUTTON.menu.input(Number(waitingCount)),
            image: "arrow.turn.down.right",
          },
        ]),
  ];
  const label = inAski
    ? back?.kind === "cell"
      ? ASKI_BUTTON.back(backTitle ?? "the Cell")
      : ASKI_BUTTON.backHome
    : ASKI_BUTTON.toAski;
  const said = dot ? `${label}, ${ASKI_BUTTON.answered}` : label;
  const act = (id: string) => {
    if (id === "fresh") void fresh();
    else if (id === "cell") startNewCell();
    else if (id === "input" && next !== undefined)
      openChat({ environmentId: next.environmentId, id: next.id });
  };

  // In a chat's dock it takes the dock's size, its face drawn as at its own and scaled down.
  const docked = use(DockItemSize);
  const size = docked?.height ?? SIZE;

  return (
    <>
      <Place>
        <Menu
          shouldOpenOnLongPress
          actions={actions}
          onPressAction={({ nativeEvent }) => act(nativeEvent.event)}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={said}
            accessibilityHint={inAski ? undefined : ASKI_BUTTON.toAskiHint}
            onPressIn={prewarmTarget}
            onPress={turn}
            hitSlop={docked?.slop ?? 6}
          >
            <View>
              <GlassSurface
                className="items-center justify-center rounded-full"
                style={{ width: size, height: size }}
              >
                {/* Copies measure this View: on iOS's glass, GlassSurface's ref is Expo's view, which can't measure. */}
                <View
                  ref={inAski ? undefined : askiStandsIn}
                  className="items-center justify-center rounded-full"
                  style={{ width: size, height: size }}
                >
                  <View
                    className="absolute items-center justify-center"
                    style={size === SIZE ? undefined : { transform: [{ scale: size / SIZE }] }}
                  >
                    <Animated.View className="items-center justify-center" style={onPipe}>
                      {face === null ? (
                        <AskiFigure height={30} ink={ink} ground={ground} />
                      ) : faceShell !== null ? (
                        <ThreadCell thread={faceShell} points={2} />
                      ) : (
                        <SymbolView name="house" size={20} tintColorClassName="accent-foreground" />
                      )}
                    </Animated.View>
                  </View>
                </View>
              </GlassSurface>
              {dot ? (
                <View
                  pointerEvents="none"
                  className="absolute right-0.5 top-0.5 size-3 rounded-full border-2 border-screen bg-foreground"
                  style={size === SIZE ? undefined : { right: 0, top: 0, width: 9, height: 9 }}
                />
              ) : null}
            </View>
          </Pressable>
        </Menu>
      </Place>
    </>
  );
}

/** Where the button stands (`askiPlace`): over the side rail's tabs where the bars run down the side, else over the composer; in a chat's dock, where the dock puts it. */
function Place(props: { readonly children: React.ReactNode }) {
  return use(DockItemSize) === null ? <OverWindow>{props.children}</OverWindow> : props.children;
}

function OverWindow(props: { readonly children: React.ReactNode }) {
  const metrics = useNativeLayoutMetrics();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { ours } = useRail();
  useRailAski();
  // Over a plan's tray when one stands on the composer: its controls are the thumb's first.
  const tray = useSyncExternalStore(standing.subscribe, standing.read, standing.read);
  const style = askiPlace({
    metrics,
    window,
    ours,
    size: SIZE,
    offRail: { right: insets.right + SIDE, bottom: insets.bottom + OVER_COMPOSER + tray },
  });
  return (
    <Animated.View
      pointerEvents="box-none"
      layout={GLIDE}
      style={{ position: "absolute", ...style }}
    >
      {props.children}
    </Animated.View>
  );
}

/** Between the rail and the composer, as the Duo opens or turns, the button glides to its new place. */
const GLIDE = LinearTransition.duration(240).easing(Easing.out(Easing.cubic));

function useKeyboardUp(): boolean {
  const [up, setUp] = useState(() => keyboardShows(Keyboard.metrics()));
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- follows the system keyboard, which reports only through events
  useEffect(() => {
    const shown = Keyboard.addListener("keyboardWillShow", (event) =>
      setUp(keyboardShows(event.endCoordinates)),
    );
    const hidden = Keyboard.addListener("keyboardWillHide", () => setUp(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return up;
}
