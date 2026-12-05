// The facts the ledger keeps about Cells (`apps/server/src/stemcells/ledger`), as the server
// records them and `GET /api/stemcells/ledger` sends them. A fact is something that happened,
// kept for good: it outlives its chat, a rollback and upstream's schema. It carries no title,
// no words a Cell or the person wrote and no path.

/** Its chat was made, at the fact's time, and has run: the fact is kept from its first run on. */
export interface Born {
  /** The name it was dealt (`stemcells/words/cellNames.ts`), kept should the names change. */
  readonly name: string;
  /**
   * The driver (`claudeAgent`, `codex`, …) of the provider its first run ran on; the
   * instance's id when the driver is unknown.
   */
  readonly driver: string | null;
  readonly projectId: string;
}

/** One of its runs completed. */
export interface Landed {
  readonly runId: string;
  /** From the run's start to its landing, in ms. */
  readonly ms: number;
  /** Of that, the time it worked alone, as growth counts it (`alone.ts`). */
  readonly aloneMs: number;
  /**
   * How many times the run stopped for the person's answer (an approval, a question, a
   * sign-in): the requests that held it, the ones growth counts as waits.
   */
  readonly asks: number;
  /** The close-out its last reply ended with, or null when it wrote none. */
  readonly closeOut: "done" | "left" | null;
}

/** One of its pull requests merged, at the time its forge gives for the merge. */
export interface Merged {
  readonly number: number;
}

/** What showed a landing: its pull request merged or passing its checks, or the checks its run ran ending clean. */
export type ShownBy = "pr-merged" | "pr-checks-passing" | "checks-clean";

/**
 * A run that landed was shown by a fact, as the needs list judged it while the Cell stood done
 * (`apps/server/src/stemcells/needs/verdict.ts`); at the landing's own time. Kept from the
 * moment it is judged on: the judgement reads the pull request's state of that moment, which
 * upstream doesn't keep, so no landing from before is read into it.
 */
export interface Proven {
  readonly runId: string;
  readonly by: ShownBy;
}

/**
 * A run that landed was judged and not shown: on its Cell's word alone, or short. Kept as
 * `Proven` is, and only for a run that worked on what it was judged by, so a Cell that only
 * answered breaks no row of landings shown. A run may have both: shown later, it is shown.
 */
export interface Unproven {
  readonly runId: string;
  readonly verdict: "claimed" | "short";
}

export interface FactData {
  readonly born: Born;
  readonly landed: Landed;
  /** It was settled, by the person or by upstream's own rules. */
  readonly settled: Readonly<Record<string, never>>;
  readonly merged: Merged;
  readonly proven: Proven;
  readonly unproven: Unproven;
}

export type FactKind = keyof FactData;

/** A fact about one Cell. `key` is its identity: the same fact read twice is recorded once. */
export type Fact = {
  readonly [Kind in FactKind]: {
    readonly key: string;
    readonly kind: Kind;
    readonly threadId: string;
    /** When it happened, by upstream's clock, as an ISO time. */
    readonly at: string;
    readonly data: FactData[Kind];
  };
}[FactKind];

/** A fact as the ledger holds it. */
export type RecordedFact = Fact & {
  /** Its place in the ledger: the order facts were recorded in. */
  readonly seq: number;
  readonly environmentId: string;
  readonly recordedAt: string;
};

/** `GET /api/stemcells/ledger`, as the server sends it. */
export interface LedgerPage {
  readonly facts: ReadonlyArray<RecordedFact>;
  /** The `after` that reads the next page, or null at the ledger's end. */
  readonly next: number | null;
  /** Whether every chat made before the ledger was has been read into it. */
  readonly backfilled: boolean;
  /** How many chats are left out for now: each couldn't be read, time after time. */
  readonly skipped: number;
}
