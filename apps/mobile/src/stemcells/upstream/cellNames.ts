// The other Cells a chat on the phone may name, by the rules the Mac reads them with
// (`stemcells/words/cellNames.ts`), from upstream's shells. A message draws again only when
// its chat's names change.
import { useThreadShellsSelected } from "./cells";
import type { EnvironmentThreadShell } from "./threads";
import { allAskiChatIds } from "../aski/chat";
import type { ChatRef } from "../chat/inView";
import {
  type MentionChat,
  namesFor,
  signatureOf,
} from "../../../../../stemcells/words/cellNames.ts";

const byShells = new WeakMap<ReadonlyArray<EnvironmentThreadShell>, Map<string, string>>();

function signatureIn(shells: ReadonlyArray<EnvironmentThreadShell>, chat: ChatRef): string {
  const key = `${chat.environmentId}\u0000${chat.threadId}`;
  let cache = byShells.get(shells);
  if (cache === undefined) byShells.set(shells, (cache = new Map()));
  const cached = cache.get(key);
  if (cached !== undefined) return cached;
  const aski = allAskiChatIds(shells);
  const mentionOf = (shell: EnvironmentThreadShell): MentionChat => ({
    environmentId: shell.environmentId,
    id: shell.id,
    projectId: shell.projectId,
    gone:
      shell.lineage.relationshipToParent === "subagent" ||
      shell.archivedAt !== null ||
      shell.deletedAt !== null,
    aski: aski.has(shell.id),
    updatedAt: shell.updatedAt,
  });
  const self = shells.find(
    (shell) => shell.id === chat.threadId && shell.environmentId === chat.environmentId,
  );
  let signature = "";
  if (self !== undefined) {
    const selfMention = mentionOf(self);
    const peers: MentionChat[] = [];
    for (const shell of shells) {
      if (shell.environmentId !== self.environmentId || shell.id === self.id) continue;
      if (!selfMention.aski && shell.projectId !== self.projectId) continue;
      if (
        shell.lineage.relationshipToParent === "subagent" ||
        shell.archivedAt !== null ||
        shell.deletedAt !== null ||
        aski.has(shell.id)
      )
        continue;
      peers.push(mentionOf(shell));
    }
    signature = signatureOf(namesFor(selfMention, peers));
  }
  cache.set(key, signature);
  return signature;
}

const EMPTY_NAMES: ReadonlyMap<string, string> = new Map();
const MAPS_MAX = 64;
const mapsBySignature = new Map<string, ReadonlyMap<string, string>>();

function mapForSignature(signature: string): ReadonlyMap<string, string> {
  if (signature === "") return EMPTY_NAMES;
  const cached = mapsBySignature.get(signature);
  if (cached !== undefined) return cached;
  const parsed: ReadonlyMap<string, string> = new Map(
    signature.split(",").map((pair) => pair.split("=") as [string, string]),
  );
  if (mapsBySignature.size >= MAPS_MAX) {
    const oldest = mapsBySignature.keys().next().value;
    if (oldest !== undefined) mapsBySignature.delete(oldest);
  }
  mapsBySignature.set(signature, parsed);
  return parsed;
}

/** The Cells the chat may name, by name; none without a chat. */
export function useNamedCells(chat: ChatRef | null): ReadonlyMap<string, string> {
  const signature = useThreadShellsSelected((shells) =>
    chat === null ? "" : signatureIn(shells, chat),
  );
  return mapForSignature(signature);
}
