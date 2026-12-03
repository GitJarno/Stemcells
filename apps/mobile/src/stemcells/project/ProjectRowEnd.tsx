// A project's row in the new chat's project list, at its end, where T3's showed the workspace's
// path (`stemcells/projects/signal.ts`). What it says comes from the list's screen
// (`ProjectSignals.tsx`), so the row loads nothing the screen doesn't. Android's row hands over
// its end, chevron and all, so there the chevron is drawn here.

import { createContext, use } from "react";
import { View } from "react-native";

import { AppText, SymbolView } from "../upstream/projectRow";
import type { ProjectRefs } from "../upstream/projectUse";

interface ProjectRows {
  /** What the row of the projects `refs` name says: "2 awake · 3h", or null. */
  readonly signalOf: (refs: ProjectRefs) => string | null;
  /** The size of T3's chevron on an Android row. */
  readonly chevronSize: number;
}

export const ProjectRowsContext = createContext<ProjectRows | null>(null);

export function ProjectRowEnd(props: {
  readonly scope: { readonly projectRefs: ProjectRefs };
  /** Android's row, which draws its chevron unless it can't be chosen. */
  readonly chevron?: boolean;
}) {
  const rows = use(ProjectRowsContext);
  const signal = rows?.signalOf(props.scope.projectRefs) ?? null;
  const chevron = props.chevron === true && rows !== null;
  if (signal === null && !chevron) return null;
  return (
    <View className="shrink-0 flex-row items-center gap-3">
      {signal === null ? null : (
        <AppText className="text-sm tabular-nums text-foreground-muted" numberOfLines={1}>
          {signal}
        </AppText>
      )}
      {chevron ? (
        <SymbolView
          name="chevron.right"
          size={rows.chevronSize}
          tintColorClassName="accent-chevron"
        />
      ) : null}
    </View>
  );
}
