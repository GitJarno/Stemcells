import * as Cause from "effect/Cause";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Equal from "effect/Equal";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Queue from "effect/Queue";
import * as Stream from "effect/Stream";
import * as SubscriptionRef from "effect/SubscriptionRef";

import * as UpstreamAsks from "../upstream/asks.ts";
import * as UpstreamNeeds from "../upstream/needs.ts";
import { askiThreadOf } from "../aski/askiThread.ts";
import { onAskiStateChange, pastAskiThreadIds } from "../aski/identity.ts";
import { leadOf } from "./brief.ts";
import { stopOf, type Stop } from "../../../../../stemcells/closeOut/closeOut.ts";
import { actedOf, briefOf, factsOf, type Acted, type Brief } from "./evidence.ts";
import {
  needOf,
  signalsOf,
  stuckFor,
  type LaterNeed,
  type Need,
  type NeedDetail,
  type Signal,
} from "./derive.ts";
import { EMPTY_NUMBERING, renumber } from "./numbers.ts";
import { conditionsOf, holdsOf, type Condition } from "./conditions.ts";
import { judgedOf, standingsOf, type CellStanding } from "./stage.ts";
import type { Judged } from "../ledger/facts.ts";
import * as Ledger from "../ledger/Ledger.ts";

/** A Cell the person settled by hand, on any device. */
export interface HandSettle {
  readonly threadId: string;
  readonly at: string;
}

export interface NeedsList {
  readonly needs: ReadonlyArray<Need>;
  /** What the person put off, soonest back first; each keeps its number for when it is back. */
  readonly later: ReadonlyArray<LaterNeed>;
  /** Every Cell in reach and its stage, for Aski's roster (stage.ts). */
  readonly cells: ReadonlyArray<CellStanding>;
  /** Each stop many Cells share, with the Cells it holds (conditions.ts). */
  readonly conditions?: ReadonlyArray<Condition>;
  /**
   * The latest settle by hand of each Cell still settled, for a day: every Mac closes the Cell's
   * panes, and a phone back from away its chat.
   */
  readonly settles?: ReadonlyArray<HandSettle>;
  /** Aski's active chat on this server, regardless of which provider or model it uses. */
  readonly askiThreadId?: string | null;
  /** Earlier Aski chats that settled after Fresh Aski, still excluded from Cell lists. */
  readonly askiPastThreadIds?: ReadonlyArray<string>;
}

/**
 * What needs the person, derived on the server from T3's thread shells on each thread change,
 * so every screen shows one list with one numbering. It holds only the shells, numbers and card
 * details it last read, the day's settles by hand, and when it last heard from each Cell: the
 * activity clock a stuck run is timed on.
 */
export class Needs extends Context.Service<
  Needs,
  {
    /** The list now; waits for the first derivation after the server starts. */
    readonly list: Effect.Effect<NeedsList>;
    /** The list now, then the whole list again each time it changes. */
    readonly changes: Stream.Stream<NeedsList>;
    /** Takes an ask off the list and leaves its Cell as it is, awake; its next run asks afresh. */
    readonly skip: (key: string) => Effect.Effect<void>;
  }
>()("t3/stemcells/needs/Needs") {}

/** Snoozes end and limits come within reach of their reset with no event to say so. */
const TIME_CHECK = Duration.seconds(60);
/** After a failed read the list starts over from a fresh snapshot. */
const RESTART_AFTER = Duration.seconds(5);
const READS = 4;
/**
 * A look this long after the last means the server wasn't running (the Mac
 * slept, or the server was down), and the Cells weren't either: every
 * activity clock starts again rather than count time nobody saw.
 */
const ABSENCE_MS = 3 * 60 * 1000;
/** A Mac closes a pane only for a settle under 10 s old; a phone away for hours, on its return. */
const SETTLES_KEPT_MS = 24 * 60 * 60 * 1000;
/** A bound on what each list carries: a busy day's settles fit well under it. */
const SETTLES_HELD = 200;
/** Skipped asks kept: a key names one run's ask, so only the latest few ever still match. */
const SKIPS_HELD = 500;

/** Where the skipped asks' keys are kept across restarts. */
export interface SkipsFile {
  readonly load: Effect.Effect<ReadonlyArray<string>>;
  readonly save: (keys: ReadonlyArray<string>) => Effect.Effect<void>;
}
const UNKEPT: SkipsFile = { load: Effect.succeed([]), save: () => Effect.void };

export const make = Effect.fn("Needs.make")(function* (
  source: UpstreamNeeds.NeedsSource,
  skipsFile: SkipsFile = UNKEPT,
  /** Where each list's judged landings go: the ledger keeps those that count (`judgementOf`). */
  prove: (judged: ReadonlyArray<Judged>) => Effect.Effect<void> = () => Effect.void,
) {
  const latest = yield* SubscriptionRef.make<NeedsList | null>(null);
  const shells = new Map<string, UpstreamNeeds.Shell>();
  const details = new Map<string, NeedDetail>();
  /** When each Cell last showed life: any event of its own work. */
  const heard = new Map<string, number>();
  let lookedAt: number | null = null;
  let settles: ReadonlyArray<{ readonly threadId: string; readonly at: number }> = [];
  let numbering = EMPTY_NUMBERING;
  let sent: NeedsList | null = null;
  let skipped = new Set(yield* skipsFile.load);
  /** A skip or Aski identity change asks the follow loop for a new list. */
  const skipsChanged = yield* Queue.sliding<void>(1);
  const stopAskiWatch = onAskiStateChange(() => {
    Queue.offerUnsafe(skipsChanged, undefined);
  });
  yield* Effect.addFinalizer(() => Effect.sync(stopAskiWatch));

  // A card's detail is read once. A miss (answered meanwhile, or unreadable)
  // is read again next time, until the shell says the ask is gone.
  const detailOf = (signal: Signal): Effect.Effect<NeedDetail> => {
    const cached = details.get(signal.key);
    if (cached !== undefined) return Effect.succeed(cached);
    const { shell } = signal;
    const pending = shell.pendingRuntimeRequest;
    const runId = shell.activeRunId ?? shell.latestRunId ?? "";
    const read: Effect.Effect<NeedDetail> =
      pending !== null
        ? Effect.map(source.request(shell.id, pending.id), (request) => ({ request }))
        : signal.kind === "plan"
          ? Effect.map(source.plan(shell.id), (plan) => ({ plan }))
          : signal.kind === "prose"
            ? Effect.map(source.reply(shell.id, runId), (reply) => {
                const stop = reply === null ? null : stopOf(reply);
                const ask = stop?.ask ?? null;
                const lead = reply === null || ask === null ? null : leadOf(reply, [ask.text]);
                return { prose: ask, stop, lead };
              })
            : signal.kind === "stuck"
              ? Effect.map(source.inFlight(shell.id, runId), (inFlight) => ({ inFlight }))
              : Effect.succeed({});
    const records = runId === "" ? Effect.succeed(null) : source.records(shell.id, runId);
    return Effect.zipWith(
      read,
      records,
      (detail, records): NeedDetail => ({
        ...detail,
        facts: records === null ? null : factsOf(records),
        acted: records === null ? "answered" : actedOf(records),
      }),
      { concurrent: true },
    ).pipe(
      Effect.tap((detail) =>
        Effect.sync(() => {
          // A report's verdict is kept like any read: the key changes with the next run.
          const missed =
            detail.request === null ||
            detail.plan === null ||
            detail.inFlight === null ||
            detail.stop === null;
          // Unread facts aren't a miss: the ask stands without them, and isn't read again for them.
          if (!missed) details.set(signal.key, detail);
        }),
      ),
    );
  };

  /** A candidate read from prose or timed on the clock is a card only once its read says so. */
  const isNeed = (signal: Signal, detail: NeedDetail, now: number) =>
    signal.kind === "prose"
      ? detail.prose != null
      : signal.kind === "stuck"
        ? stuckFor(signal, detail.inFlight ?? null, now) !== null
        : true;

  const publish = Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    if (lookedAt !== null && now - lookedAt > ABSENCE_MS) {
      for (const id of heard.keys()) heard.set(id, now);
    }
    lookedAt = now;
    const autoResume = yield* source.autoResume;
    const candidates = signalsOf([...shells.values()], now, heard);
    const live = new Set(candidates.map((signal) => signal.key));
    for (const key of details.keys()) if (!live.has(key)) details.delete(key);
    const read = yield* Effect.forEach(
      candidates,
      (signal) => Effect.map(detailOf(signal), (detail) => ({ signal, detail })),
      { concurrency: READS },
    );
    const kept = read.filter(
      ({ signal, detail }) => isNeed(signal, detail, now) && !skipped.has(signal.key),
    );
    numbering = renumber(
      numbering,
      kept.map(({ signal }) => signal),
    );
    // The pull request is read off the shell each time: its checks go on after the run.
    const briefs = new Map<string, Brief>();
    for (const { signal, detail } of read) {
      const brief = briefOf(detail.facts ?? null, UpstreamNeeds.pullRequestOf(signal.shell));
      if (brief !== null) briefs.set(signal.shell.id, brief);
    }
    const needs: Array<Need> = [];
    const later: Array<LaterNeed> = [];
    for (const { signal, detail } of kept) {
      const need = needOf(
        signal,
        detail,
        numbering.byKey.get(signal.key) ?? 0,
        briefs.get(signal.shell.id) ?? null,
      );
      if (signal.later === null) needs.push(need);
      else later.push({ ...need, until: DateTime.formatIso(DateTime.makeUnsafe(signal.later)) });
    }
    const stops = new Map<string, Stop>();
    const acted = new Map<string, Acted>();
    for (const { signal, detail } of read) {
      if (detail.stop != null) stops.set(signal.shell.id, detail.stop);
      if (detail.acted !== undefined) acted.set(signal.shell.id, detail.acted);
    }
    settles = settles.filter((settle) => now - settle.at < SETTLES_KEPT_MS);
    // A Cell with an ask is the person's to answer first, whatever else stopped it.
    const asking = new Set(needs.map((need) => need.parentThreadId ?? need.threadId));
    const allShells = [...shells.values()];
    const conditions = conditionsOf(allShells, now, autoResume, asking);
    const askiThreadId = askiThreadOf(allShells);
    const askiPastThreadIds = pastAskiThreadIds();
    const list: NeedsList = {
      needs: needs.toSorted((a, b) => a.number - b.number),
      later: later.toSorted((a, b) => a.until.localeCompare(b.until) || a.number - b.number),
      cells: standingsOf(allShells, needs, stops, now, briefs, holdsOf(conditions)),
      conditions,
      settles: settles.map((settle) => ({
        threadId: settle.threadId,
        at: DateTime.formatIso(DateTime.makeUnsafe(settle.at)),
      })),
      askiThreadId,
      ...(askiPastThreadIds.length > 0 ? { askiPastThreadIds } : {}),
    };
    // Before the list is compared: a landing whose proof wasn't kept yet is handed in again.
    yield* prove(judgedOf(list.cells, shells, acted));
    if (sent !== null && Equal.equals(list, sent)) return;
    sent = list;
    yield* SubscriptionRef.set(latest, list);
  });

  const follow = Effect.gen(function* () {
    yield* source.ready;
    const snapshot = yield* source.snapshot;
    const readAt = yield* Clock.currentTimeMillis;
    shells.clear();
    for (const shell of snapshot.shells) {
      shells.set(shell.id, shell);
      if (!heard.has(shell.id)) heard.set(shell.id, readAt);
    }
    // After a restart the day's settles by hand are read back, so a Mac away meanwhile still closes them.
    const settledLately = snapshot.shells
      .flatMap((shell) =>
        shell.settledAt === null
          ? []
          : [{ threadId: shell.id, at: DateTime.toEpochMillis(shell.settledAt) }],
      )
      .filter((shell) => readAt - shell.at < SETTLES_KEPT_MS)
      .toSorted((a, b) => a.at - b.at)
      .slice(-SETTLES_HELD);
    settles = yield* source.handSettles(settledLately.map((shell) => shell.threadId));
    yield* publish;
    yield* Stream.merge(
      source.changedThreads(snapshot.sequence),
      Stream.merge(
        Stream.map(Stream.tick(TIME_CHECK), () => []),
        Stream.map(Stream.fromQueue(skipsChanged), () => []),
      ),
    ).pipe(
      Stream.runForEach((changed) =>
        Effect.gen(function* () {
          const heardAt = yield* Clock.currentTimeMillis;
          for (const { threadId, lively, settledByHandAt } of changed) {
            if (lively) heard.set(threadId, heardAt);
            if (settledByHandAt !== undefined) {
              settles = [
                ...settles.filter((settle) => settle.threadId !== threadId),
                { threadId, at: settledByHandAt },
              ].slice(-SETTLES_HELD);
            }
          }
          yield* Effect.forEach(
            changed,
            ({ threadId }) =>
              Effect.map(source.shell(threadId), (shell) => {
                // Unsettled since, or gone: its settle by hand no longer stands.
                const unsettled = shell === null || shell.settledAt === null;
                if (unsettled && settles.some((settle) => settle.threadId === threadId)) {
                  settles = settles.filter((settle) => settle.threadId !== threadId);
                }
                if (shell !== null && shell.archivedAt === null) {
                  shells.set(threadId, shell);
                  return;
                }
                shells.delete(threadId);
                heard.delete(threadId);
              }),
            { concurrency: READS, discard: true },
          );
          yield* publish;
        }),
      ),
    );
  });

  yield* follow.pipe(
    Effect.catchCauseIf(
      (cause) => !Cause.hasInterruptsOnly(cause),
      (cause) =>
        Effect.logWarning("The needs list stopped; it starts again from a snapshot", cause),
    ),
    Effect.andThen(Effect.sleep(RESTART_AFTER)),
    Effect.forever,
    Effect.forkScoped,
  );

  const changes = SubscriptionRef.changes(latest).pipe(
    Stream.filter((list): list is NeedsList => list !== null),
  );
  const list = Stream.runHead(changes).pipe(
    Effect.map(Option.getOrElse((): NeedsList => ({ needs: [], later: [], cells: [] }))),
  );
  const skip = Effect.fn("Needs.skip")(function* (key: string) {
    if (skipped.has(key)) return;
    skipped = new Set([...skipped, key].slice(-SKIPS_HELD));
    yield* skipsFile.save([...skipped]);
    yield* Queue.offer(skipsChanged, undefined);
  });
  return Needs.of({ list, changes, skip });
});

export const layer = Layer.effect(
  Needs,
  Effect.gen(function* () {
    const source = yield* UpstreamNeeds.makeNeedsSource;
    const ledger = yield* Ledger.Ledger;
    return yield* make(source, yield* UpstreamAsks.makeSkipsFile, ledger.prove);
  }),
).pipe(Layer.provide(Ledger.layer));
