// What a Cell on the phone reads from upstream: its chat's shell and the
// status T3's own list gives it, the chats in view, each environment's
// providers (whose colours a Cell wears), and the theme it stands on.
// `cells.contract.test.ts` pins the statuses a Cell's face is read from.

import { useAtomValue } from "@effect/atom-react";
import { ProjectId, type EnvironmentId } from "@t3tools/contracts";

import { useAppearancePreferences } from "../../features/settings/appearance/AppearancePreferencesProvider";
import { useProject } from "../../state/entities";
import { threadListEnvironmentsAtom } from "../../state/presentation";
import { environmentThreadShells } from "../../state/threads";
import { quietShellsOf } from "./quietShells";
import type { EnvironmentThreadShell } from "./threads";

export * from "./threads";
export { AppText } from "../../components/ui/AppText";
export { useProject } from "../../state/entities";
export { SymbolView } from "../../components/ui/AppSymbol";
export { HeaderItemsWidthContext } from "../../native/header-items-width";
export { GlassSurface } from "../../components/ui/GlassSurface";
export { ProviderIcon } from "../../components/ProviderIcon";
export { PullRequestGlyph } from "../../features/pull-requests/pullRequestGlyphs";
export { pullRequestStatus } from "../../features/pull-requests/pullRequestStatus";
export type { ThreadPrPresentation } from "../../state/thread-pr-presentation";

/** The project of an ask, which names its machine and project in plain words off the wire. */
export function useProjectAt(place: {
  readonly environmentId: string;
  readonly projectId: string;
}) {
  return useProject({
    environmentId: place.environmentId as EnvironmentId,
    projectId: ProjectId.make(place.projectId),
  });
}

const quietShellsAtom = quietShellsOf(environmentThreadShells);

/**
 * What `select` reads from every chat the phone knows; the caller draws again only when that
 * changes. A streaming chat's shell is as of its last change that isn't a streamed item: its
 * `updatedAt`, item counts and latest message wait for the next one (`quietShells.ts`).
 */
export function useThreadShellsSelected<A>(
  select: (threads: ReadonlyArray<EnvironmentThreadShell>) => A,
): A {
  return useAtomValue(quietShellsAtom, select);
}

/** Each environment's providers, by environment: a Cell's driver is its provider's. */
export function useEnvironmentProviders() {
  return useAtomValue(threadListEnvironmentsAtom).providersByEnvironmentId;
}

/** What `select` reads from each environment's providers; the caller draws again only when that changes. */
export function useEnvironmentProvidersSelected<A>(
  select: (byEnvironment: ReturnType<typeof useEnvironmentProviders>) => A,
): A {
  return useAtomValue(threadListEnvironmentsAtom, (environments) =>
    select(environments.providersByEnvironmentId),
  );
}

/** Whether the phone is drawn light or dark. */
export function useThemeAppearance(): "light" | "dark" {
  return useAppearancePreferences().themeAppearance;
}
