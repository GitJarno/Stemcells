// What one chat calls another: Aski by its own name, any other Cell by the
// name its tab shows (`cell/name.ts`), the name its peer frame gave it too.

import { MAIL } from "../../../../../stemcells/words/cellMail.ts";
import { ASKI_INSTANCE_ID, ASKI_TITLE, isKnownAskiThread } from "../aski/setup";
import { cellNameOf } from "../cell/name";
import { gistOf } from "./exchange";

interface ShellFacts {
  readonly providerInstanceId: string;
  readonly parentThreadId: string | null;
}

/**
 * Whether the other chat is Aski's: with its shell, the top-level chat on
 * Aski's instance; without one, the Aski chat this browser remembers.
 */
export function isAskiChat(threadId: string, shell?: ShellFacts | null): boolean {
  if (isKnownAskiThread(threadId)) return shell == null || shell.parentThreadId === null;
  return shell == null
    ? false
    : shell.providerInstanceId === ASKI_INSTANCE_ID && shell.parentThreadId === null;
}

/** The other chat's name. */
export function peerNameOf(threadId: string, shell?: ShellFacts | null): string {
  return isAskiChat(threadId, shell) ? ASKI_TITLE : cellNameOf(threadId);
}

/** A `t3_thread_send` row's words: "Mail to Otter: Took 0044." */
export function sentLabel(sent: { readonly to: string; readonly text: string }): string {
  const { gist } = gistOf(sent.text);
  return `${MAIL} to ${peerNameOf(sent.to)}: ${gist}`;
}
