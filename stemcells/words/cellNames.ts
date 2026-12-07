// A Cell's name, dealt from its chat's thread id into the names in `cellNames.json`: the
// same chat gets the same name on every screen, with nothing stored. Two chats can draw one
// name; nothing deals them apart yet. Below, a chat naming another, on the Mac and the phone
// alike.

import data from "./cellNames.json" with { type: "json" };
import { mapProse } from "./prose.ts";

/** Every name a Cell may be called by. */
export const NAMES: readonly string[] = data.names;

const MASK = (1n << 64n) - 1n;
const ENCODER = new TextEncoder();
const NAME_CACHE_MAX = 4_096;
const nameCache = new Map<string, string>();

/** FNV-1a over the words' UTF-8, in 64 bits. */
export function fnv1a(words: string): bigint {
  let hash = 0xcbf29ce484222325n;
  for (const byte of ENCODER.encode(words)) hash = ((hash ^ BigInt(byte)) * 0x100000001b3n) & MASK;
  return hash;
}

/** The name of the Cell whose chat has this thread id. */
export function cellNameOf(threadId: string): string {
  const cached = nameCache.get(threadId);
  if (cached !== undefined) return cached;
  const name = NAMES[Number(fnv1a(threadId) % BigInt(NAMES.length))]!;
  if (nameCache.size >= NAME_CACHE_MAX) {
    const oldest = nameCache.keys().next().value;
    if (oldest !== undefined) nameCache.delete(oldest);
  }
  nameCache.set(threadId, name);
  return name;
}

/** A chat as the names read it. */
export interface MentionChat {
  readonly environmentId: string;
  readonly id: string;
  readonly projectId: string;
  /** A Subcell, archived or deleted: never named. */
  readonly gone: boolean;
  readonly aski: boolean;
  /** Its last activity, as an ISO time. */
  readonly updatedAt: string;
}

/** What a link carries as a thread id. */
const LINKABLE_ID = /^[a-z0-9_-]{1,128}$/i;

/**
 * The names `self` may use, and the chat each means: the other Cells of its project on its
 * server, as the roster tells a Cell who works beside it; Aski names any. With two of one
 * name, the one active last.
 */
export function namesFor(
  self: MentionChat,
  chats: ReadonlyArray<MentionChat>,
): ReadonlyMap<string, string> {
  const latest = new Map<string, MentionChat>();
  for (const chat of chats) {
    if (
      chat.id === self.id ||
      chat.environmentId !== self.environmentId ||
      chat.gone ||
      chat.aski ||
      (!self.aski && chat.projectId !== self.projectId) ||
      !LINKABLE_ID.test(chat.id)
    )
      continue;
    const name = cellNameOf(chat.id);
    const held = latest.get(name);
    if (held === undefined || chat.updatedAt > held.updatedAt) latest.set(name, chat);
  }
  return new Map([...latest].map(([name, chat]) => [name, chat.id]));
}

/** The names in one line: equal while the names are. */
export function signatureOf(names: ReadonlyMap<string, string>): string {
  // `sort`, not `toSorted`, on fresh arrays here and below: the phone's Hermes lacks it.
  return [...names]
    .map(([name, id]) => `${name}=${id}`)
    .sort()
    .join(",");
}

/** The text with each name in `names` outside code and links written as `[Name](hrefOf(id))`. */
export function linkCellNames(
  text: string,
  names: ReadonlyMap<string, string>,
  hrefOf: (threadId: string) => string,
): string {
  if (names.size === 0) return text;
  const alternatives = [...names.keys()]
    .sort((a, b) => b.length - a.length)
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  // A whole, capitalised word, "@" before it or not; never part of a path, a handle or a longer word.
  const named = new RegExp(
    `(?<![\\p{L}\\p{N}_./#@-])@?(${alternatives})(?![\\p{L}\\p{N}_-])`,
    "gu",
  );
  const link = (line: string) =>
    line.replace(named, (_whole, name: string) => `[${name}](${hrefOf(names.get(name)!)})`);
  return mapProse(text, link);
}
