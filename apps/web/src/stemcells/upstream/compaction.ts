// What the auto-compact window takes from upstream: the settings row, its
// select and search anchor, the Claude instance it belongs to, and the
// context bar's usage.

import {
  type ContextWindowSnapshot,
  deriveLatestContextWindowSnapshot,
  latestProviderTurnTokenUsage,
} from "@t3tools/client-runtime/state/context-window";

import { useQuietThreadProjection, useQuietThreadVisibleTurnItems } from "~/state/entities";
import type { CellRef } from "../tabs/layout";
import { threadRefOf } from "./routes";

export { defaultInstanceIdForDriver, ProviderDriverKind } from "@t3tools/contracts";
export { SettingsRow } from "~/components/settings/settingsLayout";
export { searchableSetting } from "./settings";
export {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
export type { ContextWindowSnapshot };

/**
 * A sent chat's context as upstream's chat view reads it for its details card: the newest report
 * of the provider thread it runs on, or what its last compaction left. Null while unknown.
 */
export function useCellContextWindow(cell: CellRef): ContextWindowSnapshot | null {
  const ref = cell.draftId === null ? threadRefOf(cell) : null;
  const projection = useQuietThreadProjection(ref)?.projection ?? null;
  const items = useQuietThreadVisibleTurnItems(ref);
  if (projection === null) return null;
  const providerThread = projection.providerThreads.find(
    (thread) => thread.id === projection.thread.activeProviderThreadId,
  );
  return deriveLatestContextWindowSnapshot(
    items,
    latestProviderTurnTokenUsage(projection.providerTurns, projection, providerThread),
    providerThread,
  );
}
