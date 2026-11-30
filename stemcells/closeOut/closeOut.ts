/**
 * Where a finished Cell says it stands: the close-out every Cell ends a stop with (provider-core's
 * `stemcells/closeOut.ts`), read by code. One reader for the server, which places the Cell by it,
 * and the views that draw it: pure, no newer built-ins.
 */
import { lastParagraph, preRead, type PreRead } from "./preread.ts";

export type Owner = "you" | "me" | "waiting";

export type CloseOut =
  | { readonly kind: "done"; readonly text: string }
  /** A Left with no owner word has none: it may still be the person's. */
  | {
      readonly kind: "left";
      readonly owner: Owner | null;
      /** The steps of the owner that matters most, read as one. */
      readonly text: string;
      readonly steps: ReadonlyArray<string>;
      /** The Cell's own steps, read as one, when someone else's come first. */
      readonly next: string | null;
    };

/** One step of a Left, before the Lefts are ranked. */
type Owned = { readonly owner: Owner | null; readonly text: string };
/** A step as written: one that says nothing is left counts for a view alone. */
type Said = Owned & { readonly nothing: boolean };

/** What a finished reply leaves: the card it makes, if any, and the Cell's own word. */
export interface Stop {
  /** What the person must answer: null when nothing is theirs. */
  readonly ask: PreRead | null;
  /** The Cell waits on something that isn't the person: it is still at work. */
  readonly waits: boolean;
  /** Its own word on where it stands: what it delivered, or what is left. */
  readonly line: string | null;
}

/** One line of a close-out, as a view draws it. */
export interface CloseOutLine {
  readonly kind: "done" | "left";
  /** A Left's owner word; null for a Done, and for a Left that names none. */
  readonly owner: Owner | null;
  readonly text: string;
  /** A Left that says nothing is left: it leaves no step, and a view still shows its words. */
  readonly nothing: boolean;
}

/** A close-out where it stands in its reply (`writtenCloseOut`). */
export interface WrittenCloseOut {
  /** Every line of it in the order written, none ranked away. */
  readonly lines: ReadonlyArray<CloseOutLine>;
  /** The reply up to the close-out's last line, and what follows it: an offer of more work. */
  readonly before: string;
  readonly after: string;
  /** The close-out's own lines, as the Cell wrote them. */
  readonly source: string;
}

/** A close-out stands among the reply's last lines, after at most an offer of more work. */
const TAIL_LINES = 6;

const LABEL =
  /^\s*(?:[-*+]\s+)?[*_]{0,2}(done|left)(?:[*_]{0,2}\s*:|\s*:[*_]{0,2})[*_]{0,2}\s*(.*?)\s*$/i;
const OWNER = /^[*_]{0,2}(you|me|waiting)[*_]{0,2}(?:\s*[—–:,.]|\s+-\s)[*_]{0,2}\s*(.*)$/i;
/** A step under a bare label: a bulleted or numbered line, or one an owner leads. */
const ITEM = /^\s*(?:[-*+]|\d+[.)])\s+(.*?)\s*$/;
/** A Left that names nothing leaves nothing. */
const NOTHING = /^(?:nothing|none|n\/?a|nil|[—–-])[.!]?$/i;
const FENCE = /^\s*(?:```|~~~)/;

const OWNER_RANK: Readonly<Record<Owner | "none", number>> = {
  you: 0,
  none: 1,
  me: 2,
  waiting: 3,
};

/** The reply's lines outside fenced code, each with its index. */
function proseLines(reply: string): ReadonlyArray<{ readonly at: number; readonly text: string }> {
  let inFence = false;
  const kept: Array<{ at: number; text: string }> = [];
  reply.split("\n").forEach((text, at) => {
    if (FENCE.test(text)) {
      inFence = !inFence;
      return;
    }
    if (!inFence && text.trim() !== "") kept.push({ at, text });
  });
  return kept;
}

/** What a reply's last lines hold, before its Lefts are ranked. */
interface Scan {
  readonly found: ReadonlyArray<{ readonly kind: "done"; readonly text: string } | Owned>;
  /** The close-out's own lines, by their index in the reply. */
  readonly gone: ReadonlySet<number>;
  readonly lines: ReadonlyArray<CloseOutLine>;
}

function scan(reply: string): Scan {
  const lines = proseLines(reply);
  const tailFrom = lines.length - TAIL_LINES;
  const found: Array<{ readonly kind: "done"; readonly text: string } | Owned> = [];
  const written: CloseOutLine[] = [];
  const gone = new Set<number>();
  for (let index = 0; index < lines.length; index++) {
    const label = LABEL.exec(lines[index]!.text);
    if (label === null) continue;
    const said = label[2] ?? "";
    const steps = said === "" ? stepsAfter(lines, index) : [];
    const head = lines[index]!.at;
    index += steps.length;
    // The block must reach the reply's last lines: a label far up is part of the report.
    if (index < tailFrom) continue;
    gone.add(head);
    for (const { at } of steps) gone.add(at);
    if (label[1]?.toLowerCase() === "done") {
      found.push({ kind: "done", text: said || steps.map((step) => step.text).join(SEP) });
      for (const text of said === "" && steps.length > 0 ? steps.map((step) => step.text) : [said])
        written.push({ kind: "done", owner: null, text, nothing: false });
      continue;
    }
    const lefts = leftsOf(said === "" ? steps : [{ at: head, text: said, indent: 0 }]);
    found.push(...lefts.filter((left) => !left.nothing));
    for (const { owner, text, nothing } of lefts)
      written.push({ kind: "left", owner, text, nothing });
  }
  return { found, gone, lines: written };
}

/** Of several Lefts, the ones that matter most, read as one; any Left outranks a Done. */
function closeOutOf(found: Scan["found"]): CloseOut | null {
  const lefts = found.flatMap((each) => ("owner" in each ? [each] : []));
  if (lefts.length === 0) {
    const done = found.find((each) => !("owner" in each));
    return done === undefined ? null : { kind: "done", text: done.text };
  }
  const rank = (left: Owned) => OWNER_RANK[left.owner ?? "none"];
  const top = Math.min(...lefts.map(rank));
  const steps = lefts.filter((left) => rank(left) === top).map((left) => left.text);
  const mine = lefts.filter((left) => left.owner === "me").map((left) => left.text);
  return {
    kind: "left",
    owner: lefts.find((left) => rank(left) === top)!.owner,
    text: steps.join(SEP),
    steps,
    next: top < OWNER_RANK.me && mine.length > 0 ? mine.join(SEP) : null,
  };
}

/**
 * The reply's close-out, and the reply without it. A label may carry its step on its own
 * line, or head a list of them, one owner a line. Of several Lefts, the ones that matter most:
 * the person's, then those with no owner, the Cell's own, then a wait; those at one rank read
 * as one. Any Left outranks a Done.
 */
export function readCloseOut(reply: string): {
  readonly closeOut: CloseOut | null;
  readonly rest: string;
} {
  const { found, gone } = scan(reply);
  if (found.length === 0) return { closeOut: null, rest: reply };
  const rest = reply
    .split("\n")
    .filter((_, at) => !gone.has(at))
    .join("\n");
  return { closeOut: closeOutOf(found), rest };
}

/**
 * The reply's close-out as its lines, for a view that draws it where it stands: null when
 * `readCloseOut` reads none, so a view and the server never disagree on whether there is one.
 */
export function writtenCloseOut(reply: string): WrittenCloseOut | null {
  const { found, gone, lines } = scan(reply);
  if (found.length === 0) return null;
  const all = reply.split("\n");
  const last = Math.max(...gone);
  const kept = (from: number, to: number) =>
    all
      .slice(from, to)
      .filter((_, at) => !gone.has(from + at))
      .join("\n")
      .trim();
  return {
    lines,
    before: kept(0, last),
    after: kept(last + 1, all.length),
    source: all.filter((_, at) => gone.has(at)).join("\n"),
  };
}

/** Steps read as one, in the order the Cell wrote them. */
const SEP = " · ";

interface Step {
  readonly at: number;
  readonly text: string;
  readonly indent: number;
}

/** The list a bare label heads: its lines up to the first that isn't a step. */
function stepsAfter(lines: ReturnType<typeof proseLines>, label: number): Step[] {
  const steps: Step[] = [];
  for (const { at, text } of lines.slice(label + 1)) {
    if (LABEL.test(text)) break;
    const step = ITEM.exec(text)?.[1] ?? (OWNER.test(text) ? text.trim() : null);
    if (step === null) break;
    steps.push({ at, text: step, indent: text.length - text.trimStart().length });
  }
  return steps;
}

/** A Left's steps. An owner alone on a line owns the steps set in under it. */
function leftsOf(steps: ReadonlyArray<Step>): Said[] {
  const lefts: Said[] = [];
  const parents: Array<{ readonly owner: Owner; readonly indent: number }> = [];
  for (const { text: said, indent } of steps) {
    while (parents.length > 0 && indent <= parents.at(-1)!.indent) parents.pop();
    const owned = OWNER.exec(said);
    const step = (owned?.[2] ?? said).trim();
    const owner = (owned?.[1]?.toLowerCase() as Owner | undefined) ?? parents.at(-1)?.owner ?? null;
    if (owned !== null && step === "" && owner !== null) {
      parents.push({ owner, indent });
      continue;
    }
    if (step === "") continue;
    lefts.push({ owner, text: step, nothing: NOTHING.test(step) });
  }
  return lefts;
}

/** What a finished reply leaves to the person, from its close-out and then its words. */
export function stopOf(reply: string): Stop {
  const { closeOut, rest } = readCloseOut(reply);
  if (closeOut === null) return { ask: preRead(reply), waits: false, line: null };
  if (closeOut.kind === "left" && (closeOut.owner === "you" || closeOut.owner === null)) {
    const { text, steps, next } = closeOut;
    const linked = (step: string) => linkNamed(step, reply);
    return {
      ask: { cue: "left", text: linked(text), steps: steps.map(linked), next },
      waits: false,
      line: text,
    };
  }
  // The Cell says it's done or its own step waits, but a real question in
  // what it wrote still wins: an offer of more work or a "next" doesn't.
  const read = lastParagraph(rest) === "" ? null : preRead(rest);
  if (read?.cue === "question") return { ask: read, waits: false, line: closeOut.text };
  return { ask: null, waits: closeOut.kind === "left", line: closeOut.text };
}

/** A link or an embed in a reply, `[label](target)` or `![label](target)`, its target as written. */
const LINKED = /!?\[([^\]\n]+)\]\((<[^>\n]+>|[^\s)]+)\)/g;
const SPECIAL = /[.*+?^${}()|[\]\\]/g;

/**
 * A step that names what its reply linked or showed ("watch cut 3", under `![Cut 3](…)`) links
 * it, so the ask opens it in place. A step with a link of its own keeps its words.
 */
export function linkNamed(step: string, reply: string): string {
  if (step.includes("](")) return step;
  const named: Array<{ readonly label: string; readonly target: string }> = [];
  for (const match of reply.matchAll(LINKED)) {
    const label = match[1]!.trim();
    if (label.length > 1) named.push({ label, target: match[2]! });
  }
  // The longest name first: "cut 3 draft" before "cut 3".
  named.sort((a, b) => b.label.length - a.label.length);
  for (const { label, target } of named) {
    const name = new RegExp(`(?<![\\w])${label.replace(SPECIAL, "\\$&")}(?![\\w])`, "i");
    const found = name.exec(step);
    if (found === null) continue;
    const end = found.index + found[0].length;
    return `${step.slice(0, found.index)}[${found[0]}](${target})${step.slice(end)}`;
  }
  return step;
}
