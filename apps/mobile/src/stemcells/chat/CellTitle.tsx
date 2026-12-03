// A chat's header on the phone: one glass capsule beside the bar's buttons, as tall as they are.
// The Cell stands in its end cap, its project's mark cut into its lower right; its name and what
// its chat is about beside it. Aski's chat has Aski. Where the row also draws the bar's glass
// (`BarGlass.tsx`), both slide up out of the way while the person reads back.

import { use, useRef, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View, type ViewInstance } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { useResolveClassNames } from "uniwind";

import { AskiFigure } from "../aski/AskiFigure";
import { useChatRole, usePipeStyle, useTitleStyle } from "../aski/turning";
import { useIsAskiChat } from "../aski/useAskiChat";
import { formingFrom } from "../cell/forming";
import { drawnTop } from "../cell/extent";
import type { Notch } from "../cell/notch";
import { useCellLook } from "../cell/roster";
import {
  cellNameOf,
  clockSeconds,
  oneLinerOf,
  poke,
  stroke,
  type Stroking,
  stroking,
} from "../cell/kit";
import { ThreadCell } from "../cell/ThreadCell";
import { tellDeed } from "../collection/read";
import { BarGlass } from "./BarGlass";
import { CellMenu, useAsleep } from "./CellMenu";
import { measureSettled } from "./settled";
import { capsuleWidth, type ChatRow, useChatRow } from "./header";
import { useReadingBack } from "./readingBack";
import { askiChatStandsIn } from "../home/copies";
import { CellAskSymbol } from "../line/StatusSymbol";
import { ProjectMark } from "../project/ProjectMark";
import { MARK_CORNER } from "../../../../../stemcells/brand/projectMark.ts";
import {
  AppText,
  type EnvironmentThreadShell,
  GlassSurface,
  HeaderItemsWidthContext,
  useChatShell,
  useProject,
} from "../upstream/cells";
import { machineConnectionOf } from "../upstream/machines";
import { useSavedConnection } from "../upstream/push";

/** The Cell's points per cell of its miniature: about the height of the two lines beside it. */
const POINTS = 2;
/**
 * The capsule's height, its glass buttons' (`barGlass`) as its row says, 44 until it does. Its
 * end cap holds the Cell.
 */
const CAPSULE = 44;
/**
 * Between the capsule and the bar's buttons, UIKit's own beside its back button; and inside it,
 * from its rim to the Cell and from the Cell to its name.
 */
const GAP = 12;
/** The project's mark at the Cell's lower right, and the cut it makes in the Cell. */
const BADGE = 12;
const CUT = 2;
/** The Cell's box (`BOX`, 13 × 14 cells): its feet on the last row, its head or hat's top above. */
const CELL = { width: 13 * POINTS, height: 14 * POINTS } as const;
/**
 * The name's and the one-liner's lines, fixed as a bar's title is. The project's mark stands level
 * with the one-liner, its middle on the line's.
 */
const NAME_LINE = 20;
const ABOUT_LINE = 16;
/**
 * How far into the Cell's box the mark stands, as a status on an avatar: over its right flank,
 * clear of its eyes (as far right as column 9) and its mouth.
 */
const BADGE_X = CELL.width - 4;

/** The mark's place on a Cell's box standing `boxTop` down a capsule `height` tall, and its cut. */
function badgeOn(boxTop: number, height: number) {
  const aboutMiddle = (height - NAME_LINE - ABOUT_LINE) / 2 + NAME_LINE + ABOUT_LINE / 2;
  const y = aboutMiddle - BADGE / 2 - boxTop;
  const notch: Notch = {
    x: BADGE_X - CUT,
    y: y - CUT,
    size: BADGE + 2 * CUT,
    radius: BADGE * MARK_CORNER + CUT,
  };
  return { x: BADGE_X, y, notch };
}
/**
 * The bar's buttons and margins, until the capsule is placed and where the bar doesn't count
 * them. A custom title keeps its natural width, so it runs under the buttons unless it's told
 * where they start.
 */
const BESIDE_BUTTONS = 152;
/** How long the row takes to slide away or back, as UIKit's bar does. */
const SLIDE_MS = 250;

/** Reads its chat itself: the header keeps the element it was handed until the chat changes. */
export function CellTitle(props: {
  readonly threadId: string;
  /** The chat is on top beside the home: Aski's copies bud off the Aski heading it. */
  readonly besideHome: boolean;
}) {
  // A new chat's from its first frame, drawn from its first message until the server has it.
  const thread = useChatShell(props.threadId);
  const row = useChatRow(props.threadId);
  return thread === undefined ? null : (
    <Title thread={thread} row={row} besideHome={props.besideHome} />
  );
}

function Title(props: {
  readonly thread: EnvironmentThreadShell;
  /** Its column's, beside the home or an inspector; the window's where there's no column. */
  readonly row: ChatRow | null;
  readonly besideHome: boolean;
}) {
  const { thread, row } = props;
  const aski = useIsAskiChat(thread.id);
  const project = useProject({ environmentId: thread.environmentId, projectId: thread.projectId });
  const saved = useSavedConnection(thread.environmentId);
  const ink = useResolveClassNames("text-foreground").color;
  const ground = useResolveClassNames("bg-screen").backgroundColor;
  const { width: windowWidth } = useWindowDimensions();
  const width = row?.width ?? windowWidth;
  const height = row?.glass ?? CAPSULE;
  const buttons = use(HeaderItemsWidthContext) ?? BESIDE_BUTTONS;
  const reduced = useReducedMotion();
  const look = useCellLook(thread.id);
  // Put to sleep, from here or the list, it sleeps here as on its row.
  const asleep = useAsleep(thread) !== null;
  // In a turn to or from Aski, the figure goes through the pipe and the words fade (`aski/pipe.ts`).
  const role = useChatRole(thread.id);
  const onPipe = usePipeStyle(role);
  const worded = useTitleStyle(role);
  /** The finger's travel over the Cell, and whether this touch soothed it: then it is no poke. */
  const hand = useRef<{ travel: Stroking | undefined; soothed: boolean }>({
    travel: undefined,
    soothed: false,
  });
  const name = aski ? "Aski" : cellNameOf(thread.id);
  const about = aski
    ? null
    : oneLinerOf(thread.title, project === null ? [name] : [name, project.title]);
  // The capsule never hugs its words: it runs from where the bar stands it to a gap short of the
  // bar's glass after it, no wider than its widest, the same in every chat it heads. Until UIKit
  // has placed it, unseen.
  const [left, setLeft] = useState<number | null | undefined>(undefined);
  const placed = useRef<ViewInstance>(null);
  const measuring = useRef<() => void>(undefined);
  const start = row?.glassStart;
  const capsule = capsuleWidth(
    left == null || start == null ? width - buttons - 2 * GAP : start - GAP - left,
    height,
  );
  const shown = left !== undefined && (row === null || start !== undefined);
  const own = row?.own ?? null;
  const away = useReadingBack(thread.id) && own !== null;
  // What it draws, its hat to its feet, centred: its box keeps room over its head for the tallest hat.
  const boxTop = (height - CELL.height) / 2 - (drawnTop(look) * POINTS) / 2;
  const badge = badgeOn(boxTop, height);
  const label = about === null ? name : `${name}, ${about}`;
  const words = (
    <Animated.View className="min-w-0 flex-1 justify-center" style={[{ height }, worded]}>
      <View className="min-w-0 flex-row items-center gap-1.5">
        <AppText
          className="shrink font-t3-bold text-[15px] text-foreground"
          style={{ lineHeight: NAME_LINE }}
          allowFontScaling={false}
          numberOfLines={1}
        >
          {name}
        </AppText>
        {aski ? null : <CellAskSymbol thread={thread} size={13} />}
      </View>
      {about === null ? null : (
        <AppText
          className="text-xs text-foreground"
          style={{ lineHeight: ABOUT_LINE }}
          allowFontScaling={false}
          numberOfLines={1}
        >
          {about}
        </AppText>
      )}
    </Animated.View>
  );
  // Wider than the bar's room, the title can't be centred: UIKit stands it a gap after the
  // leading buttons, the same wherever the capsule ends, and the capsule is drawn from there.
  return (
    <View
      ref={placed}
      pointerEvents="box-none"
      style={{ width, height, opacity: shown ? 1 : 0 }}
      onLayout={() => {
        measuring.current?.();
        measuring.current = measureSettled(
          () => placed.current,
          (at) => setLeft(at?.x ?? null),
        );
      }}
    >
      <Animated.View
        pointerEvents={away ? "none" : "box-none"}
        accessibilityElementsHidden={away}
        style={{
          width,
          height,
          opacity: away ? 0 : 1,
          transform: [{ translateY: away ? -(height + 3 * GAP) : 0 }],
          transitionProperty: ["opacity", "transform"],
          transitionDuration: reduced ? 0 : SLIDE_MS,
        }}
      >
        <View
          accessibilityRole="header"
          accessibilityLabel={label}
          className="flex-row items-center"
          style={{ width: capsule, height, paddingLeft: GAP, paddingRight: 16 }}
        >
          <GlassSurface
            chrome="none"
            tintColor={null}
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { borderRadius: height / 2 }]}
          >
            {null}
          </GlassSurface>
          {aski ? (
            <Animated.View style={[{ marginRight: GAP }, onPipe]}>
              <View ref={props.besideHome ? askiChatStandsIn : undefined}>
                <AskiFigure height={CELL.height} ink={ink} ground={ground} />
              </View>
            </Animated.View>
          ) : (
            <Animated.View style={[{ width: CELL.width, height, marginRight: GAP }, onPipe]}>
              <View style={{ ...CELL, position: "absolute", top: boxTop }}>
                {/* A tap on the Cell is a poke: it answers in the state it is in (`cell/acting.ts`). */}
                <Pressable
                  accessible={false}
                  hitSlop={8}
                  onTouchStart={() => {
                    hand.current = { travel: undefined, soothed: false };
                  }}
                  onTouchMove={(event) => {
                    // A finger rubbed back and forth over it: a stroke (`cell/stroke.ts`).
                    if (reduced) return;
                    const at = clockSeconds();
                    const { next, stroked } = stroking(
                      hand.current.travel,
                      event.nativeEvent.pageX,
                      at,
                    );
                    hand.current.travel = next;
                    if (!stroked) return;
                    hand.current.soothed = true;
                    if (stroke(thread.id, at) !== undefined && saved !== null)
                      tellDeed(
                        thread.environmentId,
                        machineConnectionOf(saved),
                        "stroked",
                        thread.id,
                      );
                  }}
                  onPress={() => {
                    if (hand.current.soothed) return;
                    // Poked until it sees stars is a deed a feat reads, told the first time.
                    if (poke(thread.id, clockSeconds())?.key === "act/dazed" && saved !== null)
                      tellDeed(
                        thread.environmentId,
                        machineConnectionOf(saved),
                        "dazed",
                        thread.id,
                      );
                  }}
                >
                  <ThreadCell
                    thread={thread}
                    points={POINTS}
                    plays
                    stage
                    away={asleep}
                    formingFrom={formingFrom(thread.id, thread.createdAt)}
                    notch={project === null ? undefined : badge.notch}
                  />
                </Pressable>
                {project === null ? null : (
                  <View
                    pointerEvents="none"
                    style={{ position: "absolute", left: badge.x, top: badge.y }}
                  >
                    <ProjectMark project={project} size={BADGE} />
                  </View>
                )}
              </View>
            </Animated.View>
          )}
          {aski ? (
            words
          ) : (
            // The rest of the capsule opens what can be done to the Cell (`CellMenu.tsx`).
            <CellMenu thread={thread} label={label} style={{ flex: 1, minWidth: 0, height }}>
              {words}
            </CellMenu>
          )}
        </View>
        {own === null || left == null || start == null ? null : (
          <View style={{ position: "absolute", left: start - left, top: 0 }}>
            <BarGlass
              threadId={thread.id}
              code={own.code}
              ring={own.ring}
              width={own.width}
              height={height}
            />
          </View>
        )}
      </Animated.View>
    </View>
  );
}
