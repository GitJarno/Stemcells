// A Cell's capsule as a button: a tap or a hold opens what can be done to the Cell from its chat
// (`capsuleMenu.ts`), as a document's title opens its menu on iOS. The home row's own actions run
// each, so a Cell put to sleep here sleeps as it would from the list; it stays open, asleep.
// Continue on another machine opens T3's own sheet, as the row's menu does.

import { useAtomValue } from "@effect/atom-react";
import { useNavigation } from "@react-navigation/native";
import { type ReactNode, useState } from "react";
import { Pressable, type StyleProp, type ViewStyle } from "react-native";

import { useMinute } from "../home/state";
import type { EnvironmentThreadShell } from "../upstream/cells";
import {
  canSnooze,
  CustomSnoozeSheet,
  Menu,
  pickSnoozePreset,
  resolveSnoozePresets,
  threadCanArchive,
  threadCanStartHandoff,
  threadListEnvironmentsAtom,
  useCanMoveThreads,
  useThreadListActions,
} from "../upstream/cellMenu";
import { effectiveSnoozed } from "../upstream/threads";
import { cellMenuActions, CUSTOM_SNOOZE, SNOOZE_PREFIX } from "./capsuleMenu";

/** Why a Cell is asleep, on the home's minute, or null while it's awake: the line's own rule (`line/line.ts`). */
export function useAsleep(thread: EnvironmentThreadShell): "snoozed" | "settled" | null {
  const now = useMinute();
  if (effectiveSnoozed(thread, { now })) return "snoozed";
  return thread.settledOverride === "settled" ? "settled" : null;
}

export function CellMenu(props: {
  readonly thread: EnvironmentThreadShell;
  /** What VoiceOver reads for the capsule: its name and what its chat is about. */
  readonly label: string;
  readonly style?: StyleProp<ViewStyle>;
  readonly children: ReactNode;
}) {
  const { thread } = props;
  const environments = useAtomValue(threadListEnvironmentsAtom);
  const actions = useThreadListActions();
  const navigation = useNavigation();
  const now = useMinute();
  const [custom, setCustom] = useState(false);
  const { environmentId } = thread;
  const movable = useCanMoveThreads(environmentId);
  const settings = environments.snoozePresetsByEnvironmentId.get(environmentId);
  const asleep = useAsleep(thread);
  const snoozable =
    environments.snoozeEnvironmentIds.has(environmentId) && canSnooze(thread, { now });
  const presets = snoozable ? resolveSnoozePresets(new Date(now), { presets: settings }) : [];
  const menu = cellMenuActions(
    {
      asleep,
      sleeps: environments.settlementEnvironmentIds.has(environmentId),
      snoozable,
      pins: environments.pinningEnvironmentIds.has(environmentId),
      pinned: thread.pinnedAt != null,
      moves: movable && threadCanStartHandoff(thread.handoff),
      running: !threadCanArchive(thread.runtime),
    },
    presets,
  );
  const snooze = (until: string) => void actions.snoozeThread(thread, until);
  return (
    <>
      {custom ? <CustomSnoozeSheet onClose={() => setCustom(false)} onSnooze={snooze} /> : null}
      <Menu
        actions={menu}
        style={props.style}
        onPressAction={({ nativeEvent: { event } }) => {
          if (event === "sleep") void actions.settleThread(thread);
          else if (event === "wake")
            void (asleep === "snoozed"
              ? actions.unsnoozeThread(thread)
              : actions.unsettleThread(thread));
          else if (event === "rename") actions.renameThread(thread);
          else if (event === "pin") void actions.pinThread(thread);
          else if (event === "unpin") void actions.unpinThread(thread);
          else if (event === "continue")
            navigation.navigate("ThreadHandoff", { environmentId, threadId: thread.id });
          else if (event === CUSTOM_SNOOZE) setCustom(true);
          else if (event.startsWith(SNOOZE_PREFIX)) {
            const preset = pickSnoozePreset({
              shown: presets,
              id: event.slice(SNOOZE_PREFIX.length),
              now: new Date(),
              presets: settings,
            });
            if (preset !== undefined) snooze(preset.snoozedUntil);
          }
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={props.label}
          className="flex-1 justify-center"
        >
          {props.children}
        </Pressable>
      </Menu>
    </>
  );
}
