// A Cell in its card on the home, its name under it (Aski in Aski's chat), its title led by its
// project's mark, its machine and pull request under the time. On Awake a card is one line, as
// Asleep's rows are, its light behind it. T3's row hands control here
// (`features/threads/thread-list-v2-items.tsx`).

import {
  cloneElement,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
  use,
  useEffect,
} from "react";
import { Platform, Pressable, View, type ViewStyle } from "react-native";
import { useAnimatedRef, useReducedMotion } from "react-native-reanimated";
import { useResolveClassNames } from "uniwind";

import { AskiFigure } from "../aski/AskiFigure";
import { type Failure, useFailureWords } from "../disk/FailureWords";
import { useIsAskiChat } from "../aski/useAskiChat";
import { formingFrom } from "../cell/forming";
import { bodyLift, cellNameOf, clockSeconds } from "../cell/kit";
import { ThreadCell } from "../cell/ThreadCell";
import { RowLight } from "../glow/RowLight";
import { rowStateOf, type RowStatus, rowStatusOf, STATUS_WORDS } from "../line/kit";
import { cellKey } from "../line/line";
import { STATUS_SYMBOL } from "../line/StatusSymbol";
import { ProjectMark } from "../project/ProjectMark";
import {
  AppText,
  type EnvironmentProject,
  type EnvironmentThreadShell,
  PullRequestGlyph,
  pullRequestStatus,
  SymbolView,
  threadHasUnseenCompletion,
  type ThreadPrPresentation,
} from "../upstream/cells";
import {
  ENVIRONMENT_MACHINE_SYMBOLS,
  type EnvironmentMachineKind,
  useDefaultRowLayout,
  useHomeSidebar,
} from "../upstream/home";
import { relativeTime } from "../upstream/needs";
import { Arrival } from "./Arrival";
import { sendCopy } from "./copies";
import { useLifted } from "./hops";
import { RowShell, useTitleMarkLayout } from "./RowShell";
import {
  CellStates,
  HomeCellsHeld,
  HomeInFront,
  HomeSearching,
  HomeStageContext,
  oneLineRows,
  useMinute,
} from "./state";
import { isAway } from "./tabs";
import { useDeparture } from "./useDeparture";

function Figure(props: { readonly thread: EnvironmentThreadShell; readonly points: number }) {
  const { thread } = props;
  const aski = useIsAskiChat(thread.id, thread.environmentId);
  const now = useMinute();
  const ink = useResolveClassNames("text-foreground").color;
  const card = useResolveClassNames("bg-grouped-card").backgroundColor;
  const reduced = useReducedMotion();
  const inFront = use(HomeInFront);
  const held = use(HomeCellsHeld);
  // Animated, so a leap can find where the row has carried its Cell on the UI thread (`Hop.tsx`).
  const box = useAnimatedRef<View>();
  // Sleep and Wake take the Cell out of its row to its stage (`hops.ts`); its place stands empty.
  useDeparture(thread, box, !aski);
  const lifted = useLifted(cellKey(thread));
  // Asked on every draw, not kept: a list row is handed another chat as it scrolls. A Cell about to form here gets its copy of Aski (`copies.ts`).
  const forming =
    aski || reduced || !inFront ? undefined : formingFrom(thread.id, thread.createdAt);
  const sendFor = () => {
    if (forming === undefined || forming <= clockSeconds()) return;
    box.current?.measureInWindow((x, y, width, height) => {
      if (width > 0) sendCopy(thread.id, { x, y, width, height }, forming);
    });
  };
  // A list row is handed another chat as it scrolls, without a new layout.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Send a forming Cell's copy of Aski to this row when the row is handed another chat.
  useEffect(sendFor, [thread.id, forming]);
  if (aski) return <AskiFigure height={props.points * 14} ink={ink} ground={card} />;
  return (
    <View
      ref={box}
      onLayout={sendFor}
      // Its body's weight, not its hat's room, on the title's line.
      style={[{ top: -bodyLift(props.points) }, lifted ? LIFTED : undefined]}
    >
      <ThreadCell
        thread={thread}
        points={props.points}
        plays
        away={isAway(thread, now)}
        formingFrom={forming}
        held={held}
      />
    </View>
  );
}

const LIFTED: ViewStyle = { opacity: 0 };

/** What a card's marks read of T3's row content (`ThreadRowItemContent`): its machine and pull request. */
export interface CardMarks {
  readonly environmentLabel: string | null;
  readonly environmentMachine?: EnvironmentMachineKind | undefined;
  readonly pr: ThreadPrPresentation | null;
  readonly pullRequestAction?: { readonly label: string; readonly onPress: () => void } | null;
}

/** The machine a card marks: only one the row names. */
const machineOf = (marks: CardMarks) =>
  marks.environmentLabel ? (marks.environmentMachine ?? null) : null;

/** Whether T3's list draws its shelves' headers: not on the home's tabs, which are the shelves. */
export function useShelfHeadersShown(): boolean {
  return use(HomeStageContext) === null;
}

/**
 * A card row's content with its Cell beside it, and its machine and pull request in its bottom
 * right while its lines are ours: rows the person arranged show their own. In the iPad's and the
 * unfolded Duo's sidebar, T3's row stays, but on Awake it is ours.
 */
export function CellBesideRow(props: {
  readonly thread: EnvironmentThreadShell;
  readonly marks: CardMarks;
  readonly sidebar?: boolean;
  readonly children: ReactNode;
}) {
  const aski = useIsAskiChat(props.thread.id, props.thread.environmentId);
  const awake = oneLineRows(use(HomeStageContext), use(HomeSearching));
  const marked = useDefaultRowLayout();
  if (awake) return <AwakeRow thread={props.thread}>{props.children}</AwakeRow>;
  if (props.sidebar) return props.children;
  const { pr, pullRequestAction } = props.marks;
  const machine = machineOf(props.marks);
  return (
    <View className="flex-row items-stretch gap-3">
      <View className="w-[52px] items-center">
        <Figure thread={props.thread} points={2} />
        <AppText
          className="mt-1.5 text-[10px] text-foreground-muted"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
        >
          {aski ? "Aski" : cellNameOf(props.thread.id)}
        </AppText>
      </View>
      <View className="min-w-0 flex-1">
        {props.children}
        {marked ? (
          <View className="absolute bottom-0.5 right-0 flex-row items-center gap-1.5">
            {machine ? (
              <SymbolView
                accessibilityLabel={props.marks.environmentLabel ?? undefined}
                name={ENVIRONMENT_MACHINE_SYMBOLS[machine]}
                size={MARK}
                tintColorClassName="accent-icon-muted"
                type="monochrome"
              />
            ) : null}
            {pr ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={pullRequestAction?.label}
                hitSlop={10}
                onPress={pullRequestAction?.onPress}
                // The row's long-press menu must not also open the pull request on release.
                onLongPress={() => undefined}
                style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
              >
                <SymbolView name={glyphOf(pr)} size={MARK} tintColorClassName={tintOf(pr)} />
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
      <Arrival thread={props.thread} fill={AWAKE_FILL} />
    </View>
  );
}

/** The card's padding, `pl-3 pr-4 py-3` (`upstream/substitutes/thread-list-v2-row-appearance.ts`): its light fills the card. */
const AWAKE_FILL = { position: "absolute", top: -12, right: -16, bottom: -12, left: -12 } as const;
/**
 * In the iPad's and the unfolded Duo's sidebar, matches the row pill's exact padding and corner
 * radius (`thread-list-v2-row-appearance.ts`) so a selected row's light never leaves top/bottom strips.
 */
const SIDEBAR_FIELD =
  Platform.OS === "android"
    ? ({
        position: "absolute",
        top: -10,
        right: -12,
        bottom: -10,
        left: -12,
        borderRadius: 20,
        overflow: "hidden",
      } as const)
    : ({
        position: "absolute",
        top: -8,
        right: -12,
        bottom: -8,
        left: -12,
        borderRadius: 12,
        overflow: "hidden",
      } as const);
/** Every row on the home's tabs, Awake's and Asleep's: room to tap one, and dark between their glows. */
const ROW_HEIGHT = 52;
/** What a row's own padding takes of that: a card's `py-3`, a slim row's `py-2`. */
const PADDED = { card: 24, slim: 16 } as const;
/** A slim row, from its Cell's own box: the row's `pl-3 py-2`, and on past its end, where the card clips. */
const SLIM_FILL = { position: "absolute", top: -8, bottom: -8, left: -12, width: 800 } as const;

/** An awake Cell's row: the Cell, its title in one line, how long it's been like this, its light. */
function AwakeRow(props: {
  readonly thread: EnvironmentThreadShell;
  readonly children: ReactNode;
}) {
  const { thread } = props;
  const key = cellKey(thread);
  const state = use(CellStates).get(key);
  const rowState = rowStateOf(state?.stage, threadHasUnseenCompletion(thread));
  const status = rowStatusOf(rowState, thread.hasPendingApprovals);
  const since =
    state !== undefined
      ? state.since
      : (thread.latestRun?.completedAt ?? thread.latestUserMessageAt ?? thread.updatedAt);
  const field = useHomeSidebar() ? SIDEBAR_FIELD : AWAKE_FILL;
  return (
    <RowShell
      className="flex-row items-center gap-2"
      style={{ minHeight: ROW_HEIGHT - PADDED.card }}
      under={
        rowState === "flying" ? <RowLight key={key} thread={thread} band fill={field} /> : null
      }
      creature={<Figure thread={thread} points={2} />}
      trailing={since ? <Since since={since} status={status} /> : null}
      over={<Arrival thread={thread} fill={field} />}
    >
      {props.children}
    </RowShell>
  );
}

const STATUS_SIZE = 13;
/** Three characters of the time's code font (an advance of about 0.6 of its 14 pt), right-aligned. */
const TIME_SLOT = Math.ceil(14 * 0.61 * 3);

/**
 * How long it's been like this, after T3's icon for what it does or needs. The icon keeps its
 * place when there's none and the time ends at the same edge, so every row's icon and time line up.
 */
export function Since(props: { readonly since: string; readonly status: RowStatus | null }) {
  const now = useMinute();
  const look = props.status === null ? null : STATUS_SYMBOL[props.status];
  return (
    <View className="flex-row items-center gap-1.5">
      <View
        style={{ width: STATUS_SIZE, height: STATUS_SIZE }}
        accessible={props.status !== null}
        accessibilityLabel={props.status === null ? undefined : STATUS_WORDS[props.status]}
      >
        {look === null ? null : (
          <SymbolView name={look.name} size={STATUS_SIZE} tintColorClassName={look.tint} />
        )}
      </View>
      <AppText
        className={`font-mono text-sm tabular-nums ${look?.ink ?? "text-foreground-muted"}`}
        style={{ minWidth: TIME_SLOT, textAlign: "right" }}
      >
        {relativeTime(props.since, Date.parse(now))}
      </AppText>
    </View>
  );
}

const MARK = 12;
const MARK_GAP = 6;

/**
 * The room for the project's mark on a title's first line, inside its text: a second line runs
 * under the mark, so no column of its own costs every line. Every title it leads is `text-base`;
 * the type grows with the app's text size and the system's, the mark too.
 */
function TitleSpace() {
  const { width } = useTitleMarkLayout();
  return <View style={{ width, height: 0 }} />;
}

/**
 * The project's mark over its room (`TitleSpace`), the title's sibling rather than inside its text:
 * React Native's iOS layout sets an inline view lower the larger the text, and a view as tall as
 * the mark makes the line taller. Its parent holds the title's text at its top left.
 */
function TitleMark(props: { readonly project: EnvironmentProject; readonly faint?: boolean }) {
  const { size, top } = useTitleMarkLayout();
  return (
    <View style={{ position: "absolute", left: 0, top, opacity: props.faint ? 0.4 : 1 }}>
      <ProjectMark project={props.project} size={size} />
    </View>
  );
}

function glyphOf(pr: ThreadPrPresentation) {
  if (pr.kind === "stack") return PullRequestGlyph.stack;
  if (pr.state === null) return PullRequestGlyph.pullRequest;
  return pullRequestStatus({ state: pr.state, isDraft: pr.isDraft }).icon;
}

/** T3's colours for a pull request's state, as its row's badge has them. */
function tintOf(pr: ThreadPrPresentation) {
  if (pr.state === null || pr.isDraft) return "accent-icon-muted";
  if (pr.state === "open") return "accent-adaptive-emerald-600-400";
  if (pr.state === "closed") return "accent-adaptive-rose-600-400";
  return "accent-adaptive-violet-600-400";
}

/** The width the marks take: each mark is a fixed size, so the title knows it before layout. */
function marksWidth(marks: CardMarks) {
  const widths = [machineOf(marks) ? MARK : 0, marks.pr ? MARK : 0].filter((width) => width > 0);
  return widths.reduce((sum, width) => sum + width, 0) + MARK_GAP * Math.max(widths.length - 1, 0);
}

/** What T3's row lines (`ThreadRowLines`) are handed, as far as a card beside a Cell reads them. */
interface RowLines {
  readonly content: CardMarks & {
    readonly title: string;
    readonly titleClassName: string;
    readonly timeLabel: string;
    readonly metrics: {
      readonly titleLineHeight: number;
      readonly onTitleTextLayout?: ComponentProps<typeof AppText>["onTextLayout"];
    };
    readonly tone: { readonly time: string };
  };
  readonly error?: { readonly text: string; readonly className: string } | null;
  readonly status?: ReactNode;
  readonly topTrailing?: ReactNode;
  readonly belowTitle?: ReactNode;
}

/**
 * A card's lines: the row hands T3's (`ThreadRowLines`, as it draws them) to `lines`, which
 * hands back ours beside a Cell (`CardLines`), and otherwise T3's, a failure in the disk's words.
 * Awake's rows are one line of ours; elsewhere a layout the person arranged (Thread rows) shows
 * as arranged.
 */
export function useCardLines(props: {
  readonly card: boolean;
  readonly sidebar: boolean;
  readonly thread: EnvironmentThreadShell;
  readonly status: string;
  readonly project: EnvironmentProject | null;
}) {
  const awake = oneLineRows(use(HomeStageContext), use(HomeSearching));
  const shipped = useDefaultRowLayout();
  const beside = props.card && (awake || (!props.sidebar && shipped));
  const { thread, project } = props;
  const failure: Failure = {
    failed: props.status === "failed",
    environmentId: thread.environmentId,
    runId: thread.latestRun?.runId ?? thread.id,
  };
  return (upstream: ReactElement<RowLines>) =>
    beside ? (
      <CardLines {...upstream.props} awake={awake} project={project} failure={failure} />
    ) : (
      <FailureLines upstream={upstream} failure={failure} />
    );
}

/** T3's row lines, a failure saying the disk's words while its machine is full. */
function FailureLines(props: {
  readonly upstream: ReactElement<RowLines>;
  readonly failure: Failure;
}) {
  const { error } = props.upstream.props;
  const words = useFailureWords(props.failure, error?.text ?? "");
  return error
    ? cloneElement(props.upstream, { error: { ...error, text: words } })
    : props.upstream;
}

/**
 * T3's card beside a Cell: its project's mark leads the title, the time keeps the marks' width so
 * a second line never runs beneath them, and an error takes the second line. On Awake one line and
 * nothing at its top right: its light and its own time say how it is (`AwakeRow`).
 */
function CardLines(
  props: RowLines & {
    readonly awake: boolean;
    readonly project: EnvironmentProject | null;
    readonly failure: Failure;
  },
) {
  const { content, error, awake, project } = props;
  const words = useFailureWords(props.failure, error?.text ?? "");
  const width = marksWidth(content);
  return (
    <>
      <View className="flex-row items-start gap-2">
        <AppText
          className={`flex-1 ${content.titleClassName}`}
          numberOfLines={awake || error ? 1 : 2}
          onTextLayout={content.metrics.onTitleTextLayout}
        >
          {project ? <TitleSpace /> : null}
          {content.title}
        </AppText>
        {project ? <TitleMark project={project} faint={awake} /> : null}
        <View
          className="flex-row items-center gap-1.5"
          style={[
            { minHeight: content.metrics.titleLineHeight },
            awake ? undefined : { minWidth: width, justifyContent: "flex-end" },
          ]}
        >
          {props.topTrailing}
          {awake
            ? null
            : (props.status ?? (
                <AppText className={`text-xs tabular-nums ${content.tone.time}`}>
                  {content.timeLabel}
                </AppText>
              ))}
        </View>
      </View>
      {props.belowTitle ? <View className="mt-1">{props.belowTitle}</View> : null}
      {error ? (
        // The project's mark leads the title's first line, so nothing stands in front of it to inset past.
        <View
          className="mt-1 flex-row items-center gap-2"
          style={{ paddingRight: awake ? 0 : width + MARK_GAP }}
        >
          <AppText className={`flex-1 text-xs ${error.className}`} numberOfLines={1}>
            {words}
          </AppText>
        </View>
      ) : null}
    </>
  );
}

/** A slim row's Cell, standing as tall as an awake row on the home's tabs; none in the iPad's and the Duo's sidebar, whose slim rows stay T3's. */
export function SlimRowCell(props: {
  readonly thread: EnvironmentThreadShell;
  readonly sidebar: boolean;
}) {
  const tabs = use(HomeStageContext) !== null || use(HomeSearching);
  if (props.sidebar) return null;
  return (
    <View
      className="justify-center"
      style={tabs ? { minHeight: ROW_HEIGHT - PADDED.slim } : undefined}
    >
      <Figure thread={props.thread} points={2} />
      <Arrival thread={props.thread} fill={SLIM_FILL} />
    </View>
  );
}

/** A slim row's project, leading its title, faint as the row is, as a card's leads its: its room in the title's text. */
export function SlimRowProject(props: {
  readonly project: EnvironmentProject | null;
  readonly sidebar: boolean;
}) {
  return props.project && !props.sidebar ? <TitleSpace /> : null;
}

/** A slim row's project mark, over its room (`SlimRowProject`), the title's sibling. */
export function SlimRowMark(props: {
  readonly project: EnvironmentProject | null;
  readonly sidebar: boolean;
}) {
  return props.project && !props.sidebar ? <TitleMark project={props.project} faint /> : null;
}

export { openOnPressIn } from "./opening";
export { swipeEdgeOf, swipeHint } from "./swipes";
