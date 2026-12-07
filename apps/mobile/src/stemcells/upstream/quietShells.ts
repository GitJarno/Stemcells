// Every chat the phone knows, each as a quiet shell: the list keeps its reference while chats only
// stream, so what reads it draws again when a chat changes, not on each streamed word. T3's own
// quiet list leaves out the chats a tag filter hides; ours reads those too (a chat opened by its
// link, Aski's) without mounting a per-thread atom for every row in the list.
import { threadRuntimeIsActive } from "@t3tools/client-runtime/state/models";
import type { ScopedThreadRef } from "@t3tools/contracts";
import * as Equal from "effect/Equal";
import { Atom } from "effect/reactivity";

import type { EnvironmentThreadShell } from "./threads";

const QUIET_IDLE_SKIP: ReadonlySet<string> = new Set(["opens"]);
const QUIET_ACTIVE_SKIP: ReadonlySet<string> = new Set([
  "opens",
  "updatedAt",
  "itemCount",
  "visibleItemCount",
  "latestVisibleMessage",
]);

function sameData(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (typeof left !== "object" || typeof right !== "object" || left === null || right === null) {
    return false;
  }
  if (Array.isArray(left)) {
    if (!Array.isArray(right) || left.length !== right.length) return false;
    for (let index = 0; index < left.length; index += 1) {
      if (!sameData(left[index], right[index])) return false;
    }
    return true;
  }
  if (Array.isArray(right)) return false;
  const prototype = Object.getPrototypeOf(left);
  if (prototype !== Object.prototype && prototype !== null) {
    return Equal.isEqual(left) && Equal.equals(left, right);
  }
  if (Object.getPrototypeOf(right) !== prototype) return false;
  const leftRecord = left as Record<string, unknown>;
  const rightRecord = right as Record<string, unknown>;
  for (const key in leftRecord) {
    if (!sameData(leftRecord[key], rightRecord[key])) return false;
  }
  for (const key in rightRecord) {
    if (rightRecord[key] !== undefined && !Object.hasOwn(leftRecord, key)) return false;
  }
  return true;
}

function sameRecordIgnoring(
  left: Record<string, unknown>,
  right: Record<string, unknown>,
  skip: ReadonlySet<string>,
): boolean {
  for (const key in left) {
    if (skip.has(key)) continue;
    if (!sameData(left[key], right[key])) return false;
  }
  for (const key in right) {
    if (skip.has(key)) continue;
    if (right[key] !== undefined && !Object.hasOwn(left, key)) return false;
  }
  return true;
}

function sameQuietShell(previous: EnvironmentThreadShell, next: EnvironmentThreadShell): boolean {
  if (previous === next) return true;
  if (
    previous.environmentId !== next.environmentId ||
    previous.connectionPhase !== next.connectionPhase ||
    previous.pendingSubagentRequest !== next.pendingSubagentRequest ||
    previous.remoteWorking !== next.remoteWorking
  ) {
    return false;
  }
  const before = previous.source;
  const after = next.source;
  if (before === after) return true;
  if (!threadRuntimeIsActive(next.runtime)) {
    return sameRecordIgnoring(
      before as unknown as Record<string, unknown>,
      after as unknown as Record<string, unknown>,
      QUIET_IDLE_SKIP,
    );
  }
  return (
    before.itemCount > 0 === after.itemCount > 0 &&
    before.visibleItemCount > 0 === after.visibleItemCount > 0 &&
    sameRecordIgnoring(
      before as unknown as Record<string, unknown>,
      after as unknown as Record<string, unknown>,
      QUIET_ACTIVE_SKIP,
    )
  );
}

export function quietShellsOf(shells: {
  readonly threadShellsAtom: Atom.Atom<ReadonlyArray<EnvironmentThreadShell>>;
  readonly quietThreadShellAtom?: (
    ref: ScopedThreadRef,
  ) => Atom.Atom<EnvironmentThreadShell | null>;
}): Atom.Atom<ReadonlyArray<EnvironmentThreadShell>> {
  let previous: ReadonlyArray<EnvironmentThreadShell> = [];
  let previousByKey = new Map<string, EnvironmentThreadShell>();
  return Atom.make((get) => {
    const live = get(shells.threadShellsAtom);
    const nextByKey = new Map<string, EnvironmentThreadShell>();
    const next: EnvironmentThreadShell[] = new Array(live.length);
    let unchanged = live.length === previous.length;
    for (let index = 0; index < live.length; index += 1) {
      const shell = live[index]!;
      const key = `${shell.environmentId}:${shell.id}`;
      const held = previousByKey.get(key);
      const kept = held !== undefined && sameQuietShell(held, shell) ? held : shell;
      nextByKey.set(key, kept);
      next[index] = kept;
      if (unchanged && kept !== previous[index]) unchanged = false;
    }
    previousByKey = nextByKey;
    if (unchanged) return previous;
    previous = next;
    return next;
  }).pipe(Atom.withLabel("stemcells-quiet-thread-shells"));
}
