/**
 * What the plan board reads from upstream: every signed-in plan's limits,
 * merged across instances and environments as upstream's Usage page merges
 * them, the plan each provider instance signs in with, and what the chats
 * are doing on each. `limits.contract.test.ts` pins what this relies on.
 */
import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId, ModelSelection } from "@t3tools/contracts";

import { useQuietThreadShell, useThreadShells } from "../../state/entities";
import { environmentPresentations } from "../../state/presentation";
import {
  readUsagePagePreferences,
  saveUsagePagePreferences,
} from "../../components/usage/usagePagePreferences";
import { usePrimarySettings } from "../../hooks/useSettings";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { formatShortTimestamp } from "../../timestampFormat";
import type { CellRef } from "../tabs/layout";
import { chatWorkOf, type ChatWork, type InstanceKey, instanceOfShell } from "./limitAccounts";
import { threadRefOf } from "./routes";
import { statusOfShell } from "./status";

export { formatDuration } from "@t3tools/shared/usageLimitsCopy";
export { ResetCredits } from "../../components/usage/UsageLimits";

export * from "./limitAccounts";

/**
 * The Usage page opens on its limits next: the plans, and under them the accounts. Upstream reads
 * the tab it kept when the page mounts, so a page already open stays on its tab.
 */
export function showLimitsOnUsage(): void {
  saveUsagePagePreferences({ ...readUsagePagePreferences(), metric: "limits" });
}

/** Every environment's providers and settings, as upstream's Usage page reads them. */
export function useLimitPresentations() {
  return useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
}

/** Points an environment's new Cells at `selection`, as upstream's settings save it. */
export function useSetNewCellsSelection() {
  const update = useAtomCommand(serverEnvironment.updateSettings, {
    label: "new Cells' account",
    reportFailure: true,
  });
  return (environmentId: string, selection: ModelSelection) =>
    update({
      environmentId: environmentId as EnvironmentId,
      input: { patch: { defaultModelSelection: selection } },
    });
}

export function useChatWork(): ChatWork {
  return chatWorkOf(useThreadShells(), (shell) => statusOfShell(shell, undefined) === "Working");
}

/** The instance a sent chat runs on; null for a draft, and for a chat this window doesn't know. */
export function useCellInstance(cell: CellRef): InstanceKey | null {
  const shell = useQuietThreadShell(cell.draftId === null ? threadRefOf(cell) : null);
  return shell === null ? null : instanceOfShell(shell);
}

// The app's words are English, so its weekdays are too.
const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short" });

/**
 * A moment as the app writes times (the person's 12- or 24-hour choice),
 * with its weekday once it isn't today: "15.40", "Tue 10.00".
 */
export function useClockFormat(now: number): (at: number) => string {
  const timestampFormat = usePrimarySettings((settings) => settings.timestampFormat);
  const today = new Date(now).toDateString();
  return (at) => {
    const time = formatShortTimestamp(new Date(at).toISOString(), timestampFormat);
    return new Date(at).toDateString() === today ? time : `${weekday.format(at)} ${time}`;
  };
}
