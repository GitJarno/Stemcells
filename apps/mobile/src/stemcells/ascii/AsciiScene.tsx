// The new chat's scene over its headline: the ASCII motor's page in a web view, a koi pond for a
// project and a fire at night for a casual chat, decoding one into the other as the draft changes.
// It draws while in sight and in front, once under Reduce Motion, and a finger it answers is felt;
// where WebGL2 isn't, Aski stands instead.

import { useIsFocused } from "@react-navigation/native";
import * as Haptics from "expo-haptics";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { AppState, type LayoutChangeEvent, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, withTiming } from "react-native-reanimated";
import { useResolveClassNames } from "uniwind";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

import type {
  FromPage,
  PageSetup,
  Rgb,
  SceneName,
  ToPage,
} from "../../../../web/src/stemcells/ascii/protocol.ts";
import { rgbOf } from "../glow/colour";
import { toneTokenOf } from "../glow/kit";
import { ENTER } from "../home/listMotion";
import { CODE_FONT, NEEDS_YOU, TONES } from "../tokens";
import { useChatsIn, useNewTaskFlow } from "../upstream/pond";
import { pondTakesWith } from "./pond";
import { PAGE_SCRIPT } from "./page.generated";

/** The scenes' type: small, so their characters read as texture and their figures as drawings. */
const FONT = { family: CODE_FONT, size: 7, line: 8.5 } as const;

/** The draft's last words a scene hears: enough for the few it answers (`scene.ts`, spells). */
const HEARD = 160;

const pageOf = (setup: PageSetup) =>
  `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">` +
  `<style>html,body{margin:0;height:100%;background:transparent;overflow:hidden;-webkit-user-select:none;-webkit-touch-callout:none}</style></head>` +
  `<body><script>window.__ASCII__=${JSON.stringify(setup)};</script>` +
  `<script>${PAGE_SCRIPT.replace(/<\/script/gi, "<\\/script")}</script></body></html>`;

function useInFront(): boolean {
  const [front, setFront] = useState(AppState.currentState === "active");
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Follows the app in and out of the front, so the pond holds while it's away.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => setFront(next === "active"));
    return () => subscription.remove();
  }, []);
  return front;
}

export function AsciiScene(props: { readonly height: number; readonly onFailed: () => void }) {
  const flow = useNewTaskFlow();
  const scene: SceneName = flow.isScratchDraft ? "fireside" : "pond";
  // The casual chats before this one: a star each over the fire.
  const past = useChatsIn(flow.isScratchDraft ? flow.selectedProject : null);
  const focused = useIsFocused();
  const front = useInFront();
  const reduced = useReducedMotion();
  const ink: Rgb = rgbOf(useResolveClassNames("text-foreground").color) ?? [236, 236, 238];
  const tone: Rgb = rgbOf(
    TONES[toneTokenOf(flow.selectedModelOption?.providerDriver ?? null)] ?? TONES["--sc-accent"],
  ) ?? [61, 64, 238];
  const living: Rgb = rgbOf(NEEDS_YOU)!;
  const view = useRef<WebView<object>>(null);
  const [width, setWidth] = useState(0);
  const [ready, setReady] = useState(false);
  const pending = useRef<(() => void) | null>(null);
  // The page is made once: what changes after is said to it, so a scene is never reloaded.
  const [page] = useState(() => pageOf({ ink, living, tone, reduced, font: FONT, scene, past }));

  const held = !(focused && front);
  const writing = flow.prompt.trim().length > 0;
  const length = useRef(flow.prompt.length);
  const say = useEffectEvent((message: ToPage) =>
    view.current?.postMessage(JSON.stringify(message)),
  );
  const typed = useEffectEvent((now: number) => {
    if (now > length.current) say({ type: "key" });
    length.current = now;
  });
  // The colours as one value, so the page hears of a change in them and not of each render.
  const colours = JSON.stringify({ ink, living, tone });
  const play = useEffectEvent(
    (words: string) =>
      new Promise<void>((resolve) => {
        pending.current = resolve;
        say({ type: "send", words, tone });
      }),
  );

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Tells the page when it is out of sight, so it draws nothing.
  useEffect(() => {
    if (ready) say({ type: "hold", on: held });
  }, [ready, held]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Tells the page when motion is reduced, so it holds one still.
  useEffect(() => {
    if (ready) say({ type: "reduced", on: reduced });
  }, [ready, reduced]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Tells the page whether words are in the field, which calls the koi.
  useEffect(() => {
    if (ready) say({ type: "writing", on: writing });
  }, [ready, writing]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- A key the person types is a bubble at the koi's mouth.
  useEffect(() => {
    if (ready) typed(flow.prompt.length);
  }, [ready, flow.prompt.length]);
  const heard = flow.prompt.slice(-HEARD);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The scene answers a few words as they are written.
  useEffect(() => {
    if (ready) say({ type: "words", text: heard });
  }, [ready, heard]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The page's colours follow the theme and the chosen agent.
  useEffect(() => {
    if (ready)
      say({ type: "paint", ...(JSON.parse(colours) as { ink: Rgb; living: Rgb; tone: Rgb }) });
  }, [ready, colours]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The draft turning casual or back changes the scene; the page decodes one into the other.
  useEffect(() => {
    if (ready) say({ type: "scene", name: scene, past });
  }, [ready, scene, past]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- While the scene is in sight and moving, a send plays in it (`pond.ts`).
  useEffect(() => {
    if (!ready || held || reduced) return;
    pondTakesWith((words) => play(words));
    return () => pondTakesWith(null);
  }, [ready, held, reduced]);

  const hear = (event: WebViewMessageEvent) => {
    let message: FromPage;
    try {
      message = JSON.parse(event.nativeEvent.data) as FromPage;
    } catch {
      return;
    }
    if (message.type === "ready") setReady(true);
    else if (message.type === "failed") props.onFailed();
    else if (message.type === "touched") void Haptics.selectionAsync();
    else if (message.type === "taken") {
      pending.current?.();
      pending.current = null;
    }
  };

  // Clear until its first frame, then in as anything new comes in. (An entering animation would
  // own the view's opacity and keep it clear.)
  const shown = useAnimatedStyle(() => ({
    opacity: withTiming(ready ? 1 : 0, { duration: ENTER.duration, easing: ENTER.easing }),
  }));

  return (
    <View
      className="w-full self-stretch"
      onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
      style={{ height: props.height }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {width > 0 ? (
        <Animated.View style={[{ flex: 1 }, shown]}>
          <WebView<object>
            ref={view}
            source={{ html: page }}
            originWhitelist={["*"]}
            onMessage={hear}
            javaScriptEnabled
            scrollEnabled={false}
            bounces={false}
            overScrollMode="never"
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            allowsLinkPreview={false}
            dataDetectorTypes="none"
            textInteractionEnabled={false}
            setSupportMultipleWindows={false}
            style={{ flex: 1, backgroundColor: "transparent" }}
            containerStyle={{ backgroundColor: "transparent" }}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}
