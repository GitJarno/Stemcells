// What the new chat's project list reads once for its rows of ours (`project/ProjectSignals.tsx`):
// every chat the phone knows, the minute, and the size of T3's chevron on an Android row.
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";

import { useAndroidControlSizing } from "../../components/ui/useAndroidControlSizing";
import { useNowMinuteMs } from "../../lib/clock";
import { useThreadShellsSelected } from "./cells";

const allShells = (shells: ReadonlyArray<EnvironmentThreadShell>) => shells;

/** Every chat the phone knows, held while chats only stream, and the minute it's read at. */
export function useProjectShells() {
  const shells = useThreadShellsSelected(allShells);
  const nowMs = useNowMinuteMs();
  return { shells, nowMs };
}

/** The size of T3's chevron on an Android row, which ours draws where the row hands over its end. */
export function useRowChevronSize(): number {
  return useAndroidControlSizing().smallIconSize;
}
