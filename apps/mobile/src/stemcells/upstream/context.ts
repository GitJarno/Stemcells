// A chat's context window as upstream's chat reads it on the Mac (`ChatView.tsx`): the newest
// report of the provider thread in use, or what its last compaction left. Read from the chat's
// detail, which is held while the chat is open.

import { useAtomValue } from "@effect/atom-react";
import {
  type ContextWindowSnapshot,
  deriveLatestContextWindowSnapshot,
  latestProviderTurnTokenUsage,
} from "@t3tools/client-runtime/state/context-window";
import type {
  EnvironmentThreadStructure,
  ThreadStructureVisibleTurnItem,
} from "@t3tools/client-runtime/state/models";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { Atom } from "effect/reactivity";

import { environmentThreadDetails } from "../../state/threads";

export type { ContextWindowSnapshot };

const NO_THREAD = Atom.make<EnvironmentThreadStructure | null>(null).pipe(
  Atom.withLabel("stemcells-context-thread:none"),
);
const NO_ITEMS = Atom.make<ReadonlyArray<ThreadStructureVisibleTurnItem>>(Object.freeze([])).pipe(
  Atom.withLabel("stemcells-context-items:none"),
);

/** How much of its context a chat holds; null before its provider has said. */
export function useContextWindow(
  chat: { readonly environmentId: string; readonly threadId: string } | null,
): ContextWindowSnapshot | null {
  const ref =
    chat === null
      ? null
      : {
          environmentId: chat.environmentId as EnvironmentId,
          threadId: chat.threadId as ThreadId,
        };
  const thread = useAtomValue(
    ref === null ? NO_THREAD : environmentThreadDetails.quietThreadAtom(ref),
  );
  const items = useAtomValue(
    ref === null ? NO_ITEMS : environmentThreadDetails.quietVisibleTurnItemsAtom(ref),
  );
  if (thread === null) return null;
  const { projection } = thread;
  const providerThread = projection.providerThreads.find(
    (each) => each.id === projection.thread.activeProviderThreadId,
  );
  return deriveLatestContextWindowSnapshot(
    items,
    latestProviderTurnTokenUsage(projection.providerTurns, projection, providerThread),
    providerThread,
  );
}
