// The dock over a chat's composer, for upstream's controls centred over it: one row riding the
// composer's top right edge, so it rises as the composer grows and with the keyboard. Right to
// left: Aski's button where it floats, the jump to the end, then the pills, which fold to icon
// and count when the row runs long (`geometry.ts`).
import { Plural, T, useGT, Var } from "gt-react-native";
import { type ComponentProps, Fragment, type ReactNode, useRef, useState } from "react";
import { type LayoutChangeEvent, Pressable, View } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  FadingTransition,
  LinearTransition,
  ReduceMotion,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
} from "react-native-reanimated";

import { SUBCELLS_PILL } from "../../../../../stemcells/words/subcells.ts";
import { useChatInView } from "../chat/inView";
import { ENTER, LEAVE, MOVE } from "../home/listMotion";
import { useOpenBrowserColumn } from "../upstream/browserColumn";
import {
  AppActivityIndicator,
  AppText,
  GlassSurface,
  ShimmeringWorkContent,
  type FloatingStatusAction,
  type FloatingWorkingStatus,
  type SubagentPillSegment,
  SymbolView,
  useComposerMeasure,
} from "../upstream/dock";
import { DockItemSize, dockKey, useDockedAski, useDockHere } from "./askiDock";
import { type DockItemKind, dockGeometry, dockOrder, FOLDS, folds } from "./geometry";

export interface DockProps {
  readonly colorScheme: "light" | "dark";
  readonly status: FloatingWorkingStatus | null;
  readonly extensionStatus?: { readonly label: string; readonly onPress: () => void } | null;
  readonly devicePreview: { readonly count: number; readonly onPress: () => void } | null;
  readonly browserPreview: { readonly count: number; readonly onPress: () => void } | null;
  readonly showScrollToEnd: boolean;
  readonly onScrollToEnd: () => void;
  readonly agents: SubagentPillSegment | null;
  readonly onOpenAgents: () => void;
  readonly queuedCount: number;
  readonly onOpenQueue: () => void;
  readonly lift?: SharedValue<number>;
}

// Opacity is no travel, so Reduce Motion keeps the fades; a move becomes one.
const ENTERING = FadeIn.duration(ENTER.duration)
  .easing(ENTER.easing)
  .reduceMotion(ReduceMotion.Never);
const EXITING = FadeOut.duration(LEAVE.duration)
  .easing(LEAVE.easing)
  .reduceMotion(ReduceMotion.Never);
const MOVING = LinearTransition.duration(MOVE.duration).easing(MOVE.easing);
const CROSS_FADING = FadingTransition.duration(ENTER.duration).reduceMotion(ReduceMotion.Never);

const NO_WIDTHS: Readonly<Partial<Record<DockItemKind, number>>> = {};

export function Dock(props: DockProps) {
  const chat = useChatInView();
  const key = chat === null ? null : dockKey(chat);
  useDockHere(key);
  const aski = useDockedAski(key);
  const measure = useComposerMeasure();
  const geometry = dockGeometry(measure);
  const reduced = useReducedMotion();
  const [column, setColumn] = useState(0);
  const [full, setFull] = useState(NO_WIDTHS);
  const lift = props.lift;
  const liftStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -(lift?.value ?? 0) }],
  }));

  const hasStatus = props.status !== null || (props.extensionStatus ?? null) !== null;
  const present = new Set<DockItemKind>();
  if (aski !== null) present.add("aski");
  if (props.showScrollToEnd) present.add("end");
  if (props.devicePreview !== null) present.add("devices");
  if (props.browserPreview !== null) present.add("browser");
  if (props.agents !== null) present.add("subcells");
  if (props.queuedCount > 0) present.add("queue");
  if (hasStatus) present.add("status");
  const order = dockOrder(present);

  const composerWidth = column - 2 * measure.inset.side;
  const folded = folds(
    order.map((kind) => full[kind] ?? geometry.height),
    geometry.gap,
    composerWidth,
  );
  const measured = (kind: DockItemKind) => (event: LayoutChangeEvent) => {
    const width = Math.round(event.nativeEvent.layout.width);
    setFull((widths) => (widths[kind] === width ? widths : { ...widths, [kind]: width }));
  };

  const cap = { height: geometry.height, radius: geometry.radius, slop: geometry.slop };
  const pills: Partial<Record<DockItemKind, (fold: boolean) => ReactNode>> = {
    devices:
      props.devicePreview === null
        ? undefined
        : (fold) => <DevicesPill {...props.devicePreview!} fold={fold} cap={cap} />,
    browser:
      props.browserPreview === null
        ? undefined
        : (fold) => <BrowserPill {...props.browserPreview!} fold={fold} cap={cap} />,
    subcells:
      props.agents === null
        ? undefined
        : () => <SubcellsPill agents={props.agents!} onPress={props.onOpenAgents} cap={cap} />,
    queue:
      props.queuedCount > 0
        ? (fold) => (
            <QueuePill
              count={props.queuedCount}
              onPress={props.onOpenQueue}
              fold={fold}
              cap={cap}
            />
          )
        : undefined,
    status: hasStatus
      ? () => (
          <StatusPill status={props.status} extension={props.extensionStatus ?? null} cap={cap} />
        )
      : undefined,
  };

  if (order.length === 0) return null;
  const slop = geometry.slop;
  return (
    <Animated.View
      pointerEvents="box-none"
      onLayout={(event) => setColumn(event.nativeEvent.layout.width)}
      style={[
        {
          position: "absolute",
          left: 0,
          right: 0,
          zIndex: 20,
          top: geometry.top - slop,
          height: geometry.height + 2 * slop,
        },
        liftStyle,
      ]}
    >
      <View
        pointerEvents="box-none"
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: measure.inset.side,
          right: geometry.right - slop,
          paddingRight: slop,
          flexDirection: "row-reverse",
          alignItems: "center",
          gap: geometry.gap,
        }}
      >
        {order.map((kind) => (
          <Animated.View
            key={kind}
            entering={ENTERING}
            exiting={EXITING}
            layout={reduced ? CROSS_FADING : MOVING}
            style={kind === "status" ? { flexShrink: 1, minWidth: 0 } : { flexShrink: 0 }}
          >
            {kind === "aski" ? (
              <DockItemSize value={{ height: geometry.height, slop }}>{aski}</DockItemSize>
            ) : kind === "end" ? (
              <JumpToEnd onPress={props.onScrollToEnd} cap={cap} />
            ) : (
              pills[kind]?.(folded && FOLDS.has(kind))
            )}
          </Animated.View>
        ))}
      </View>
      {/* Each pill whole, unseen, so the row knows whether it fits before it folds. */}
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ position: "absolute", opacity: 0, top: 0, left: 0, flexDirection: "row" }}
      >
        {order
          .filter((kind) => pills[kind] !== undefined)
          .map((kind) => (
            <View key={kind} onLayout={measured(kind)} style={{ alignSelf: "flex-start" }}>
              {pills[kind]?.(false)}
            </View>
          ))}
      </View>
    </Animated.View>
  );
}

interface Cap {
  readonly height: number;
  readonly radius: number;
  readonly slop: number;
}

/** A capsule of the dock's height on the app's glass; round where it holds only an icon. */
function Glass(props: {
  readonly cap: Cap;
  readonly round?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <GlassSurface
      className="flex-row items-center justify-center"
      style={{
        height: props.cap.height,
        minWidth: props.cap.height,
        borderRadius: props.cap.radius,
        ...(props.round ? { width: props.cap.height } : null),
      }}
    >
      {props.children}
    </GlassSurface>
  );
}

const iconSize = (cap: Cap) => Math.round(cap.height / 2);
/** An icon leading a pill stands where it would in a round item: concentric with the left cap. */
const leading = (cap: Cap) => ({
  paddingLeft: cap.radius - iconSize(cap) / 2,
  paddingRight: cap.radius - iconSize(cap) / 4,
});

function Press(
  props: Omit<ComponentProps<typeof Pressable>, "hitSlop"> & {
    readonly cap: Cap;
    readonly children: ReactNode;
  },
) {
  const { cap, children, ...rest } = props;
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={{ top: cap.slop, bottom: cap.slop, left: cap.slop, right: cap.slop }}
      {...rest}
      style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
    >
      {children}
    </Pressable>
  );
}

function JumpToEnd(props: { readonly onPress: () => void; readonly cap: Cap }) {
  const gt = useGT();
  // On the touch's start, as upstream's: a press that waited for the lift lost the next tap.
  const pressedIn = useRef(false);
  return (
    <Press
      cap={props.cap}
      accessibilityLabel={gt("Scroll to end")}
      onPressIn={() => {
        pressedIn.current = true;
        props.onPress();
      }}
      onPressOut={() => {
        setTimeout(() => {
          pressedIn.current = false;
        }, 0);
      }}
      onPress={() => {
        if (!pressedIn.current) props.onPress();
      }}
    >
      <Glass cap={props.cap} round>
        <SymbolView
          name={{ ios: "chevron.down", android: "keyboard_arrow_down" }}
          size={iconSize(props.cap)}
          tintColorClassName="accent-icon"
          type="monochrome"
        />
      </Glass>
    </Press>
  );
}

function Label(props: { readonly children: ReactNode }) {
  return (
    <AppText
      className="shrink font-t3-medium text-xs text-foreground tabular-nums"
      numberOfLines={1}
    >
      {props.children}
    </AppText>
  );
}

function CountPill(props: {
  readonly cap: Cap;
  readonly icon: ComponentProps<typeof SymbolView>["name"];
  readonly label: ReactNode;
  readonly accessibilityLabel: string;
  readonly accessibilityHint: string;
  readonly onPress: () => void;
}) {
  return (
    <Press
      cap={props.cap}
      accessibilityLabel={props.accessibilityLabel}
      accessibilityHint={props.accessibilityHint}
      onPress={props.onPress}
    >
      <Glass cap={props.cap}>
        <View className="flex-row items-center gap-1.5" style={leading(props.cap)}>
          <SymbolView
            name={props.icon}
            size={iconSize(props.cap)}
            tintColorClassName="accent-icon"
            type="monochrome"
          />
          <Label>{props.label}</Label>
        </View>
      </Glass>
    </Press>
  );
}

function DevicesPill(props: {
  readonly count: number;
  readonly onPress: () => void;
  readonly fold: boolean;
  readonly cap: Cap;
}) {
  const gt = useGT();
  return (
    <CountPill
      cap={props.cap}
      icon={{ ios: "iphone", android: "smartphone" }}
      label={
        props.fold ? (
          props.count
        ) : (
          <T>
            <Plural
              n={props.count}
              singular="One device open"
              other={
                <>
                  <Var>{props.count}</Var> devices open
                </>
              }
            />
          </T>
        )
      }
      accessibilityLabel={gt("{count, plural, =1 {View device} other {View {count} devices}}", {
        count: props.count,
      })}
      // Upstream's words, which keep their translations; the builds say Cell for thread.
      accessibilityHint={gt("Watch and control devices open in this thread")}
      onPress={props.onPress}
    />
  );
}

function BrowserPill(props: {
  readonly count: number;
  readonly onPress: () => void;
  readonly fold: boolean;
  readonly cap: Cap;
}) {
  const gt = useGT();
  const chat = useChatInView();
  const openColumn = useOpenBrowserColumn();
  return (
    <CountPill
      cap={props.cap}
      icon="globe"
      label={
        props.fold ? (
          props.count
        ) : (
          <T>
            <Plural
              n={props.count}
              singular="One tab open"
              other={
                <>
                  <Var>{props.count}</Var> tabs open
                </>
              }
            />
          </T>
        )
      }
      accessibilityLabel={gt(
        "{count, plural, =1 {View browser} other {View {count} browser tabs}}",
        { count: props.count },
      )}
      accessibilityHint={gt("Watch and control browser tabs open in this thread")}
      // Beside the chat where the screen has a column for it, as the browser's own button.
      onPress={() => {
        if (chat === null || !openColumn(chat)) props.onPress();
      }}
    />
  );
}

function SubcellsPill(props: {
  readonly agents: SubagentPillSegment;
  readonly onPress: () => void;
  readonly cap: Cap;
}) {
  return (
    <CountPill
      cap={props.cap}
      icon="person.2"
      label={props.agents.label}
      accessibilityLabel={SUBCELLS_PILL.label(props.agents.accessibilityLabel)}
      accessibilityHint={SUBCELLS_PILL.hint}
      onPress={props.onPress}
    />
  );
}

function QueuePill(props: {
  readonly count: number;
  readonly onPress: () => void;
  readonly fold: boolean;
  readonly cap: Cap;
}) {
  const gt = useGT();
  return (
    <CountPill
      cap={props.cap}
      icon="list.number"
      label={
        props.fold
          ? props.count
          : gt("{count, plural, other {{count} queued}}", { count: props.count })
      }
      accessibilityLabel={gt("{count, plural, other {Open queue, {count} messages}}", {
        count: props.count,
      })}
      accessibilityHint={gt("Opens queued messages to send now, edit, or remove")}
      onPress={props.onPress}
    />
  );
}

/** The chat's state in words, with what can be done about it: one pill, its parts split by a rule. */
function StatusPill(props: {
  readonly status: FloatingWorkingStatus | null;
  readonly extension: { readonly label: string; readonly onPress: () => void } | null;
  readonly cap: Cap;
}) {
  const gt = useGT();
  const { status, extension, cap } = props;
  const actions: ReadonlyArray<FloatingStatusAction> =
    status?.kind === "goal"
      ? status.actions
      : status?.kind === "stop" && status.action !== null
        ? [status.action]
        : [];
  const extensionPart =
    extension !== null && status?.kind !== "extension" ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={extension.label}
        accessibilityHint={gt("Shows the full Pi status")}
        onPress={extension.onPress}
        hitSlop={{ top: cap.slop, bottom: cap.slop }}
        className="shrink flex-row items-center px-3 active:opacity-70"
        style={{ height: cap.height }}
      >
        <Label>{extension.label}</Label>
      </Pressable>
    ) : null;
  return (
    <Glass cap={cap}>
      <View className="shrink flex-row items-center" style={{ height: cap.height }}>
        {status !== null ? <StatusLabel status={status} cap={cap} /> : null}
        {extensionPart !== null ? (
          <>
            {status !== null ? <Rule /> : null}
            {extensionPart}
          </>
        ) : null}
        {actions.map((action) => (
          <Fragment key={action.label}>
            <Rule />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={action.accessibilityLabel}
              accessibilityState={{ disabled: action.disabled }}
              disabled={action.disabled}
              onPress={action.onPress}
              hitSlop={{ top: cap.slop, bottom: cap.slop }}
              className={`items-center justify-center px-3 active:opacity-70 ${action.disabled ? "opacity-50" : ""}`}
              style={{ height: cap.height }}
            >
              <Label>{action.label}</Label>
            </Pressable>
          </Fragment>
        ))}
      </View>
    </Glass>
  );
}

function Rule() {
  return <View className="h-4 w-px bg-border" />;
}

function StatusLabel(props: { readonly status: FloatingWorkingStatus; readonly cap: Cap }) {
  const { status, cap } = props;
  const size = Math.round(iconSize(cap) * 0.9);
  const row = (mark: ReactNode, label: ReactNode) => (
    <View className="shrink flex-row items-center gap-1.5" style={leading(cap)}>
      {mark}
      {label}
    </View>
  );
  const press = (
    accessibilityLabel: string,
    onPress: () => void,
    content: ReactNode,
  ): ReactNode => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      hitSlop={{ top: cap.slop, bottom: cap.slop }}
      className="shrink active:opacity-70"
    >
      {content}
    </Pressable>
  );
  const still = (accessibilityLabel: string, content: ReactNode) => (
    <View accessible accessibilityLabel={accessibilityLabel} className="shrink">
      {content}
    </View>
  );
  switch (status.kind) {
    case "connection":
      return press(
        status.label,
        status.onPress,
        row(<View className="size-2 rounded-full bg-red-500" />, <Label>{status.label}</Label>),
      );
    case "extension":
      return press(
        status.label,
        status.onPress,
        row(
          <Label>{status.label}</Label>,
          <SymbolView name="chevron.down" size={10} tintColorClassName="accent-foreground" />,
        ),
      );
    case "child-input":
      return press(
        status.accessibilityLabel,
        status.onPress,
        row(
          <SymbolView name="text.bubble" size={size} tintColorClassName="accent-foreground" />,
          <Label>{status.label}</Label>,
        ),
      );
    case "stop":
      return still(
        status.label,
        row(
          status.unresponsive ? (
            <SymbolView
              name="exclamationmark.triangle"
              size={size}
              tintColorClassName="accent-warning-foreground"
              type="monochrome"
            />
          ) : (
            <AppActivityIndicator size="small" colorClassName="accent-icon-muted" />
          ),
          <Label>{status.label}</Label>,
        ),
      );
    case "goal":
      return still(
        status.accessibilityLabel,
        row(
          <SymbolView
            name="target"
            size={size}
            tintColorClassName="accent-foreground"
            type="monochrome"
          />,
          <Label>{status.label}</Label>,
        ),
      );
    case "preparing":
      return still(
        status.label,
        row(
          <SymbolView
            name="arrow.triangle.branch"
            size={size}
            tintColorClassName="accent-foreground"
            type="monochrome"
          />,
          <ShimmeringWorkContent
            className="flex-none"
            textClassName="font-t3-medium"
            compact
            icon="arrow.triangle.branch"
            iconSubtleColor="transparent"
            label={status.label}
            showIcon={false}
          />,
        ),
      );
  }
}
