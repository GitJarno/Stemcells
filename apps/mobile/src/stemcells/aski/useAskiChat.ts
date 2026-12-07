// Aski's own chats as the views read them (`chat.ts` picks them).

import { useMemo } from "react";

import { type EnvironmentThreadShell, useThreadShellsSelected } from "../upstream/cells";
import { useProjects } from "../upstream/plans";
import { askiChatsOf, useAskiVersion } from "./chat";

/** Scratch project keys (`environmentId:projectId`) for fallback recovery on pre-upgrade servers. */
export function useScratchProjectKeys(): ReadonlySet<string> {
  const projects = useProjects();
  return useMemo(() => {
    const keys = new Set<string>();
    for (const project of projects) {
      if (project.title === "No project" || project.workspaceRoot.endsWith("/scratch")) {
        keys.add(`${project.environmentId}:${project.id}`);
      }
    }
    return keys;
  }, [projects]);
}

/** Whether `threadId` is Aski's own chat on its machine. */
export function useIsAskiChat(threadId: string): boolean {
  useAskiVersion();
  const scratch = useScratchProjectKeys();
  return useThreadShellsSelected((threads) => askiChatsOf(threads, scratch).has(threadId));
}

/** Aski's chat on `environmentId`'s machine, or on the first machine that has one when none is named. */
export function useAskiChat(environmentId: string | null): EnvironmentThreadShell | null {
  useAskiVersion();
  const scratch = useScratchProjectKeys();
  return useThreadShellsSelected((threads) => {
    const own = askiChatsOf(threads, scratch);
    return (
      threads.find(
        (thread) =>
          own.has(thread.id) && (environmentId === null || thread.environmentId === environmentId),
      ) ?? null
    );
  });
}
