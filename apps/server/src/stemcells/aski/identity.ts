// Aski's thread identity on this server: a role decoupled from providerInstanceId so Aski can run
// on any provider or model (Claude, Codex, Antigravity/Neon, OpenCode, etc.) without losing its
// identity, persona, or cross-project tools when the person switches models.
import { ASKI_INSTANCE_ID } from "./instanceId.ts";

export interface AskiState {
  readonly v: 1;
  readonly threadId: string | null;
  readonly past: ReadonlyArray<string>;
}

export const EMPTY_ASKI_STATE: AskiState = { v: 1, threadId: null, past: [] };

export interface AdoptionShell {
  readonly id: string;
  readonly projectId: string;
  readonly providerInstanceId: string;
  readonly parentThreadId: string | null;
  readonly deleted: boolean;
  readonly archived: boolean;
  readonly settled: boolean;
  readonly pinned: boolean;
  readonly createdAtMs: number;
}

let state: AskiState = EMPTY_ASKI_STATE;
const listeners = new Set<(next: AskiState) => void>();

export function currentAskiState(): AskiState {
  return state;
}

export function currentAskiThreadId(): string | null {
  return state.threadId;
}

export function pastAskiThreadIds(): ReadonlyArray<string> {
  return state.past;
}

export function isCurrentAskiThread(threadId: string): boolean {
  return state.threadId !== null && state.threadId === threadId;
}

export function isKnownAskiThread(threadId: string): boolean {
  return (state.threadId !== null && state.threadId === threadId) || state.past.includes(threadId);
}

export function setAskiState(next: AskiState): void {
  const same =
    next.threadId === state.threadId &&
    next.past.length === state.past.length &&
    next.past.every((id, index) => id === state.past[index]);
  state = next;
  if (!same) {
    for (const listener of listeners) listener(state);
  }
}

export function resetAskiState(): void {
  setAskiState(EMPTY_ASKI_STATE);
}

export function onAskiStateChange(listener: (next: AskiState) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Moves the current Aski thread (if any) into `past` and sets `nextThreadId` as active. */
export function withFreshAskiThread(current: AskiState, nextThreadId: string): AskiState {
  const past = new Set(current.past);
  if (current.threadId !== null && current.threadId !== nextThreadId) {
    past.add(current.threadId);
  }
  past.delete(nextThreadId);
  return { v: 1, threadId: nextThreadId, past: [...past] };
}

function rankPinnedNewestFirst(a: AdoptionShell, b: AdoptionShell): number {
  const pinnedDiff = (a.pinned ? 0 : 1) - (b.pinned ? 0 : 1);
  return pinnedDiff !== 0 ? pinnedDiff : b.createdAtMs - a.createdAtMs;
}

const isActive = (shell: AdoptionShell): boolean => !shell.settled || shell.pinned;

/**
 * Resolves Aski's persisted state against current shells: keeps an active persisted thread
 * regardless of provider, else adopts an active legacy `"aski"` or pinned scratch chat, and
 * records settled or older legacy `"aski"` threads in `past` rather than resurrecting them.
 */
export function adoptAskiState(
  shells: ReadonlyArray<AdoptionShell>,
  existing: AskiState,
  scratchProjectId: string | null,
): { readonly state: AskiState; readonly changed: boolean } {
  const liveTop = shells.filter(
    (shell) => shell.parentThreadId === null && !shell.deleted && !shell.archived,
  );
  const byId = new Map(liveTop.map((shell) => [shell.id, shell]));

  const existingShell = existing.threadId !== null ? byId.get(existing.threadId) : undefined;
  let threadId: string | null =
    existingShell !== undefined && isActive(existingShell) ? existingShell.id : null;

  const legacyAll = liveTop
    .filter((shell) => shell.providerInstanceId === ASKI_INSTANCE_ID)
    .toSorted(rankPinnedNewestFirst);

  if (threadId === null) {
    const legacyActive = legacyAll.filter(isActive);
    if (legacyActive.length > 0) {
      threadId = legacyActive[0]!.id;
    } else if (scratchProjectId !== null) {
      const scratchPinned = liveTop
        .filter((shell) => shell.projectId === scratchProjectId && shell.pinned && !shell.settled)
        .toSorted((a, b) => b.createdAtMs - a.createdAtMs);
      if (scratchPinned.length > 0) {
        threadId = scratchPinned[0]!.id;
      }
    }
  }

  const past = new Set(existing.past);
  if (existing.threadId !== null && existing.threadId !== threadId) {
    past.add(existing.threadId);
  }
  for (const shell of legacyAll) {
    if (shell.id !== threadId) past.add(shell.id);
  }
  if (threadId !== null) past.delete(threadId);

  const next: AskiState = { v: 1, threadId, past: [...past] };
  const changed =
    next.threadId !== existing.threadId ||
    next.past.length !== existing.past.length ||
    next.past.some((id, index) => id !== existing.past[index]);
  return { state: next, changed };
}
