// Replaces `components/ui/AppBar.tsx`, iOS's bar (`substitutes.cjs`; Android's stays T3's). In a
// chat's header the Cell stands beside its name (`chat/CellTitle.tsx`); git, files and terminal are
// one Code menu before the plan ring, over the page; the messages scroll under the bar with no band.
// On the open Duo the title row draws the menu and ring, to slide them away (`chat/readingBack.ts`).
import { useIsFocused } from "@react-navigation/native";
import { cloneElement, use, useLayoutEffect, useRef, useState } from "react";
import { View, type ViewInstance } from "react-native";

import * as Upstream from "../../../components/ui/AppBar";
import { createNativeHeaderMenu } from "../../../components/ui/nativeHeaderMenu.ios";
import { Toolbar } from "../../../components/ui/Toolbar";
import {
  useAdaptiveWorkspaceLayout,
  useWorkspacePaneState,
} from "../../../features/layout/adaptive-workspace-context";
import { useWorkspaceCompose } from "../../../features/layout/workspace/useWorkspaceCompose";
import { isDuoDevice } from "../../../lib/device-type";
import { useDeviceType, useNativeColumnLayoutMetrics } from "../../../native/native-layout-metrics";
import { NativeStackScreenOptions } from "../../../native/StackHeader";
import { CellTitle } from "../../chat/CellTitle";
import { codeMenu } from "../../chat/code";
import {
  barGlass,
  ChatHeaderContext,
  composeInBar,
  glassStart,
  glassWidth,
  setChatRow,
  titleRowWidth,
} from "../../chat/header";
import { measureSettled, type Placed } from "../../chat/settled";
import { NO_HEADER_BAND } from "../../edge/headerEdge";
import { PlanRing } from "../../limits/PlanRing";
import { useHasLimits } from "../limits";

export * from "../../../components/ui/AppBar";

/**
 * The bar's title in a Cell's chat; the bar renders it, so it reads its chat itself. The bar
 * stands outside the column, so what only the column knows is handed in.
 */
function cellTitleOf(threadId: string, besideHome: boolean) {
  return () => <CellTitle threadId={threadId} besideHome={besideHome} />;
}

export function AppBar(
  props: Parameters<typeof Upstream.AppBar>[0],
): ReturnType<typeof Upstream.AppBar> {
  const chat = use(ChatHeaderContext);
  if (chat === null || props.embedded || props.sheet) return <Upstream.AppBar {...props} />;
  return <ChatBar {...props} threadId={chat.threadId} titled={chat.titled} draft={chat.draft} />;
}

/** A chat's bar; its own component, so only a chat's bar follows the panes. */
function ChatBar(
  props: Parameters<typeof Upstream.AppBar>[0] & {
    readonly threadId: string;
    readonly titled: boolean;
    readonly draft: boolean;
  },
) {
  const { threadId, titled, draft, ...bar } = props;
  // A draft's bar holds the title view its chat fills (`ChatHeaderContext`).
  const ownTitle = titled || draft;
  const metrics = useNativeColumnLayoutMetrics();
  const device = useDeviceType();
  const { layout } = useAdaptiveWorkspaceLayout();
  const { panes } = useWorkspacePaneState();
  const onTop = useIsFocused();
  const hasLimits = useHasLimits();
  const offered = useWorkspaceCompose() !== null;
  // The home stands in the column beside this one, not floating over it, and no page covers it.
  const besideHome = layout.variant === "expanded" && panes.primarySidebarVisible && onTop;
  const code = codeMenu(bar.actions ?? [], bar.menus ?? []);
  // Beside the home on the open Duo, iOS keeps the bar in place as the person reads back.
  const slides = titled && isDuoDevice(device) && layout.variant === "expanded";
  const width = titleRowWidth(metrics);
  // The chat's screen in the window: undefined until measured, null if it never settled.
  const [screen, setScreen] = useState<Placed | null | undefined>(undefined);
  const probe = useRef<ViewInstance>(null);
  const measuring = useRef<() => void>(undefined);
  const start =
    screen === undefined
      ? undefined
      : screen === null || metrics === null
        ? null
        : glassStart({
            metrics,
            screen,
            device,
            code: code !== null,
            ring: hasLimits,
            compose: composeInBar({ device, metrics, offered, draft }),
          });
  const glass = barGlass(device).button;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Hands the title row to the title the native bar renders outside the column.
  useLayoutEffect(() => {
    setChatRow(
      threadId,
      width === null || start === null
        ? null
        : {
            width,
            glassStart: start,
            glass,
            own: slides
              ? {
                  code,
                  ring: hasLimits,
                  width: glassWidth(device, { code: code !== null, ring: hasLimits }),
                }
              : null,
          },
    );
    return () => setChatRow(threadId, null);
  }, [threadId, width, start, glass, slides, code, hasLimits, device]);
  // Over the page on every posture: left to UIKit, a menu rides the Duo's rail.
  const codeButton =
    code === null
      ? null
      : cloneElement(createNativeHeaderMenu(code), { axisBehavior: "horizontalOnly" });
  const ring = hasLimits ? (
    <Toolbar.Custom key="plan">
      <PlanRing threadId={titled ? threadId : undefined} />
    </Toolbar.Custom>
  ) : null;
  const ours = slides ? [] : [codeButton, ring].filter((each) => each !== null);
  return (
    <>
      {/* The bar renders in the chat's screen, under its native bar: this measures where it stands. */}
      <View
        ref={probe}
        pointerEvents="none"
        style={{ position: "absolute", left: 0, right: 0, top: 0, height: 0 }}
        onLayout={() => {
          measuring.current?.();
          measuring.current = measureSettled(
            () => probe.current,
            setScreen,
            (at) => at.width > 0,
          );
        }}
      />
      <Upstream.AppBar
        {...bar}
        subtitle={titled ? null : bar.subtitle}
        actions={[]}
        menus={[]}
        trailing={ours.length === 0 ? bar.trailing : [bar.trailing, ...ours]}
      />
      <NativeStackScreenOptions
        options={{
          scrollEdgeEffects: NO_HEADER_BAND,
          headerTitle: ownTitle ? cellTitleOf(threadId, besideHome) : undefined,
          // Ours slides; UIKit's would only follow where the bar shares the screen with no home.
          ...(slides ? { unstable_headerMinimizationBehavior: "never" as const } : {}),
        }}
        optionsVersion={[threadId, titled, ownTitle, besideHome, slides]}
      />
    </>
  );
}
