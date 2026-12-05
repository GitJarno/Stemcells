// The one deriver: every fact true of a chat now, from upstream's records of it (`factsOf`) and
// of each run (`landedOf`, a page at a time), run by the live tap and the backfill alike; a
// landing judged (`judgementOf`) is told from the needs list's judgement as it is made. It decides;
// it reads and writes nothing (`Ledger.ts` keeps what is new).

import * as DateTime from "effect/DateTime";

import { aloneIn } from "../../../../../stemcells/ledger/alone.ts";
import type { Fact, ShownBy } from "../../../../../stemcells/ledger/facts.ts";
import { cellNameOf } from "../../../../../stemcells/words/cellNames.ts";
import { readCloseOut } from "../../../../../stemcells/closeOut/closeOut.ts";
import type { Acted } from "../needs/evidence.ts";
import type { Landing, Proof } from "../needs/verdict.ts";
import type { LedgerRun, LedgerThread } from "../upstream/ledger.ts";

/** An ISO time as upstream writes its own; null when the words aren't a time. */
function isoOf(words: string | null): string | null {
  const ms = words === null ? Number.NaN : Date.parse(words);
  return Number.isFinite(ms) ? DateTime.formatIso(DateTime.makeUnsafe(ms)) : null;
}

/** The facts of a chat itself: it was born, it is settled, a pull request of its merged. */
export function factsOf(thread: LedgerThread): Fact[] {
  const { threadId } = thread;
  const facts: Fact[] = [];
  // Born of its first run, on that run's provider: a chat read as it is made and one read long
  // after then say the same, though the first write is kept.
  if (thread.ran) {
    facts.push({
      key: `born:${threadId}`,
      kind: "born",
      threadId,
      at: thread.createdAt,
      data: { name: cellNameOf(threadId), driver: thread.driver, projectId: thread.projectId },
    });
  }
  // Each settle is its own fact: a chat settled, taken up again and settled again did both.
  if (thread.settledAt !== null) {
    facts.push({
      key: `settled:${threadId}:${thread.settledAt}`,
      kind: "settled",
      threadId,
      at: thread.settledAt,
      data: {},
    });
  }
  for (const merge of thread.merged) {
    // Only at the forge's own merge time. Upstream reads a merge again until its forge gives
    // one, and a time of ours (its last read) would stand for good: the first write is kept.
    const at = isoOf(merge.mergedAt);
    if (at === null) continue;
    facts.push({
      key: `merged:${threadId}:${merge.id}`,
      kind: "merged",
      threadId,
      at,
      data: { number: merge.number },
    });
  }
  return facts;
}

/**
 * The fact of a run, when it landed. Landed is completed and nothing else: a run stopped,
 * failed, cancelled or rolled back didn't land, and one still going counts once it does.
 */
export function landedOf(run: LedgerRun): Fact[] {
  if (run.status !== "completed" || run.startedAt === null || run.completedAt === null) return [];
  const from = Date.parse(run.startedAt);
  const to = Date.parse(run.completedAt);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return [];
  const waits = run.requests.map((request) => ({
    from: Date.parse(request.createdAt),
    to: request.resolvedAt === null ? Infinity : Date.parse(request.resolvedAt),
  }));
  return [
    {
      key: `landed:${run.runId}`,
      kind: "landed",
      threadId: run.threadId,
      at: run.completedAt,
      data: {
        runId: run.runId,
        ms: Math.max(0, to - from),
        aloneMs: aloneIn({ from, to, waits }),
        // The same requests growth counts as waits: the ones that held the run.
        asks: run.requests.length,
        closeOut: run.reply === null ? null : (readCloseOut(run.reply).closeOut?.kind ?? null),
      },
    },
  ];
}

/** A Cell standing done, and how the needs list judged the landing of its latest run. */
export interface Judged {
  readonly threadId: string;
  readonly runId: string;
  /** When the run landed, as an ISO time. */
  readonly landedAt: string;
  readonly landing: Landing;
  /** What the run did toward a pull request (`actedOf`). */
  readonly acted: Acted;
  /** Its pull request's checks still run: a landing not shown yet may be once they end. */
  readonly pending: boolean;
}

/** What each proof says showed a landing; null for one that shows nothing. */
const SHOWN_BY: Readonly<Record<Proof, ShownBy | null>> = {
  "pr-merged": "pr-merged",
  "pr-checks-passing": "pr-checks-passing",
  "checks-clean": "checks-clean",
  stopped: null,
  "rolled-back": null,
  failed: null,
  "pr-checks-failing": null,
  "check-failed": null,
  left: null,
  word: null,
};

/**
 * How a run that worked toward its pull request was judged; a run that only answered counts neither
 * way, though its own clean checks still show it. Not shown now, it may be once its pull request
 * merges (shown wins); one whose checks still run waits to be judged.
 */
export function judgementOf(judged: Judged): Fact[] {
  const { threadId, runId, landedAt: at, landing } = judged;
  if (landing.verdict === "shown") {
    const by = SHOWN_BY[landing.proof];
    // A pull request shows only the run that handed its work over: edits never pushed aren't in it.
    return by === null || (judged.acted !== "handed" && by !== "checks-clean")
      ? []
      : [{ key: `proven:${runId}`, kind: "proven", threadId, at, data: { runId, by } }];
  }
  if (judged.acted === "answered" || judged.pending) return [];
  return [
    {
      key: `unproven:${runId}`,
      kind: "unproven",
      threadId,
      at,
      data: { runId, verdict: landing.verdict },
    },
  ];
}
