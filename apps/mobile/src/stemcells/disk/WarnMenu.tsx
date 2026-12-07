import type { ReactElement } from "react";

import { DISK_AUTO_PREPARE, DISK_WARN, diskBytes } from "../../../../../stemcells/words/disk.ts";
import { Dialog, Menu, useMachineConnection } from "../upstream/disk";
import { chooseAutoPrepare, useAutoPrepare } from "./autoPrepare";
import { WARN_CHOICES } from "./kit";
import { chooseWarnBelow } from "./warn";

const AUTO_PREPARE_ID = "auto-prepare";

/**
 * How little free space warns about a machine (and optionally whether to auto-prepare a cleanup
 * Cell below it), chosen from a native menu over `children`.
 */
export function WarnMenu(props: {
  readonly environmentId: string;
  readonly warnBelow: number;
  /** Show the auto-prepare toggle in this menu (true on the home notification cog). */
  readonly showAutoPrepare?: boolean;
  readonly children: ReactElement;
}) {
  const connection = useMachineConnection(props.environmentId);
  const autoPrepare = useAutoPrepare(props.environmentId, connection);
  if (connection === null) return null;
  const showAutoPrepare = props.showAutoPrepare ?? true;
  const choose = async (warnBelow: number) => {
    if (!(await chooseWarnBelow(props.environmentId, connection, warnBelow))) {
      Dialog.alert(DISK_WARN.failed, "Try again in a moment.");
    }
  };
  const toggleAutoPrepare = async (next: boolean) => {
    if (!(await chooseAutoPrepare(props.environmentId, connection, next))) {
      Dialog.alert(DISK_AUTO_PREPARE.failed, "Try again in a moment.");
    }
  };
  const thresholdActions = WARN_CHOICES.map((choice) => ({
    id: String(choice),
    title: diskBytes(choice),
    state: choice === props.warnBelow ? ("on" as const) : ("off" as const),
  }));
  const actions = showAutoPrepare
    ? [
        {
          id: "warn-threshold",
          title: DISK_WARN.menuTitle,
          displayInline: true,
          subactions: thresholdActions,
        },
        {
          id: "auto-prepare-section",
          title: "",
          displayInline: true,
          subactions: [
            {
              id: AUTO_PREPARE_ID,
              title: DISK_AUTO_PREPARE.menuTitle,
              subtitle: DISK_AUTO_PREPARE.menuSubtitle,
              state: autoPrepare ? ("on" as const) : ("off" as const),
            },
          ],
        },
      ]
    : thresholdActions;
  return (
    <Menu
      title={showAutoPrepare ? "" : DISK_WARN.menuTitle}
      actions={actions}
      onPressAction={({ nativeEvent }) => {
        if (nativeEvent.event === AUTO_PREPARE_ID) {
          void toggleAutoPrepare(!autoPrepare);
          return;
        }
        const choice = Number(nativeEvent.event);
        if (Number.isFinite(choice) && choice !== props.warnBelow) void choose(choice);
      }}
      accessibilityLabel={DISK_WARN.label}
      accessibilityRole="button"
    >
      {props.children}
    </Menu>
  );
}
