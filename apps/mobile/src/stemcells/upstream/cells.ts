// What a Cell on the phone reads from upstream: its chat's shell and the
// status T3's own list gives it, the chats in view, each environment's
// providers (whose colours a Cell wears), and the theme it stands on.
// `cells.contract.test.ts` pins the statuses a Cell's face is read from.

import { useAtomValue } from "@effect/atom-react";
import { asLaunchingThread } from "@t3tools/client-runtime/state/thread-inbox";
import { ProjectId, type EnvironmentId } from "@t3tools/contracts";
import { useMessages } from "gt-react-native";

import { useAppearancePreferences } from "../../features/settings/appearance/AppearancePreferencesProvider";
import { appAtomRegistry } from "../../state/atom-registry";
import { useProject } from "../../state/entities";
import {
  pendingThreadCreationOutcomesAtom,
  pendingThreadCreationShell,
} from "../../state/pending-thread-creation";
import { threadListEnvironmentsAtom } from "../../state/presentation";
import { threadOutboxManager } from "../../state/thread-outbox";
import { environmentThreadShells } from "../../state/threads";
import { launchOf } from "../chat/header";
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

/** Imperative lookup of a single chat's shell without subscribing to the full thread list. */
export function readThreadShell(
  environmentId: string,
  threadId: string,
): EnvironmentThreadShell | undefined {
  return appAtomRegistry
    .get(quietShellsAtom)
    .find((thread) => thread.environmentId === environmentId && thread.id === threadId);
}

/**
 * A chat's shell as its screen draws it: the server's, or, until the server has the chat, the one
 * upstream draws a new chat from as its first message goes (`use-thread-selection.ts`), launching
 * as upstream's list shows it (`withLaunchingThreads`).
 */
export function useChatShell(threadId: string): EnvironmentThreadShell | undefined {
  const shell = useThreadShellsSelected((threads) => threads.find((one) => one.id === threadId));
  const queued = useAtomValue(threadOutboxManager.queuedMessagesByThreadKeyAtom);
  const outcomes = useAtomValue(pendingThreadCreationOutcomesAtom);
  const resolve = useMessages();
  const launch = shell === undefined ? launchOf(threadId, queued, outcomes) : null;
  const launching = launch === null ? null : pendingThreadCreationShell(launch, resolve);
  return shell ?? (launching === null ? undefined : asLaunchingThread(launching));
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
