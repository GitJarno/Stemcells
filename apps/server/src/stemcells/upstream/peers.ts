/**
 * Where upstream builds a provider's text at a turn's start (`ProviderTurnStartService`) and
 * for a steer (`ProviderTurnControlService`), a message from another Cell gets the peer frame
 * and a turn's start the who's-here note when it changed (decision 6). The text is upstream's
 * (context references written out), then framed.
 */
import {
  type OrchestrationMessageContext,
  type OrchestrationV2ThreadShell,
  ProjectId,
  repositoryGroupingKeyOf,
  type ThreadId,
  withMessageSenderNote,
} from "@t3tools/contracts";
import { projectComposerContextForProvider } from "@t3tools/shared/composerContextReferences";
import * as Clock from "effect/Clock";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";

import { ASKI_PERSONA } from "../../../../../stemcells/aski/persona.ts";
import type { ProjectionStoreV2Shape } from "../../orchestration-v2/ProjectionStore.ts";
import type { ProjectService } from "../../project/ProjectService.ts";
import { newsFor, planForMessage, tieMessage } from "../aski/book.ts";
import { isCurrentAskiThread } from "../aski/identity.ts";
import { ASKI_INSTANCE_ID } from "../aski/instanceId.ts";
import { newsNote, planNote } from "../aski/note.ts";
import { elsewhereNow } from "../peers/elsewhere.ts";
import { cellsOnTheWire } from "../peers/onTheWire.ts";
import { providerTextOf, type ThreadFacts } from "../peers/frame.ts";
import { mailOf } from "../peers/link.ts";
import { type RosterThread, rosterOf, rosterText, signatureOf } from "../peers/roster.ts";

type Store = Pick<ProjectionStoreV2Shape, "getThreadShell">;
type Projects = Pick<ProjectService["Service"], "listShells">;

type Message = Parameters<typeof withMessageSenderNote>[0] & {
  readonly id?: string | undefined;
  readonly text: string;
  readonly context?: OrchestrationMessageContext | undefined;
};

/**
 * Each project's repository key: upstream's own grouping, by its remote.
 * Who's here is extra: no failure of it, a defect included, may fail a turn.
 */
export const repoKeysOf = (projects: Projects) =>
  projects.listShells().pipe(
    Effect.map(
      (shells) =>
        new Map(
          shells.flatMap((project) =>
            project.repositoryIdentity
              ? [[project.id as string, repositoryGroupingKeyOf(project.repositoryIdentity)]]
              : [],
          ),
        ),
    ),
    Effect.catchCause((cause) =>
      Effect.logWarning("Stemcells couldn't read the projects' repositories", cause).pipe(
        Effect.as(new Map<string, string>()),
      ),
    ),
  );

const factsOf = (shell: OrchestrationV2ThreadShell, repo: string | null): ThreadFacts => ({
  id: shell.id,
  title: shell.title,
  projectId: shell.projectId,
  repo,
  providerInstanceId: shell.providerInstanceId,
  parentThreadId: shell.lineage.parentThreadId,
  relationshipToParent: shell.lineage.relationshipToParent,
});

const contextTextOf = (message: Message) =>
  projectComposerContextForProvider({
    text: message.text,
    records: message.context?.records ?? [],
  });

// Upstream's own sender note for what our frame doesn't cover: a scheduled task, a tool, a linked environment.
const upstreamTextOf = (message: Message) => withMessageSenderNote(message, contextTextOf(message));

// Untraced, as `rosterNote` is: each runs inside `text`'s or `providerText`'s span.
const framed = Effect.fnUntraced(function* (
  store: Store,
  threadId: ThreadId,
  message: Message,
  repos: ReadonlyMap<string, string>,
) {
  const text = contextTextOf(message);
  if (!cellsOnTheWire()) return upstreamTextOf(message);
  // Mail from a linked environment names its sender in its id, as the
  // receiving server made it: there is no sender thread here.
  const id = message.id;
  const mail = id === undefined ? null : mailOf(id);
  if (id !== undefined && mail !== null) {
    const known = elsewhereNow()?.senderOf(id) ?? { environment: null, title: null };
    return providerTextOf({
      text,
      senderThreadId: undefined,
      sender: null,
      recipient: null,
      elsewhere: { threadId: mail.threadId, ...known },
    });
  }
  const senderThreadId = message.senderThreadId;
  if (senderThreadId === undefined) return upstreamTextOf(message);
  const read = (id: ThreadId) =>
    store.getThreadShell(id).pipe(
      Effect.map((shell) =>
        shell === null ? null : factsOf(shell, repos.get(shell.projectId) ?? null),
      ),
      Effect.orElseSucceed(() => null),
    );
  const [sender, recipient] = yield* Effect.all([read(senderThreadId), read(threadId)]);
  return providerTextOf({ text, senderThreadId, sender, recipient });
});

/** The text thread `threadId`'s provider reads for a message that steers its turn. */
export const providerText = Effect.fn("Stemcells.peers.providerText")(function* (
  store: Store,
  threadId: ThreadId,
  message: Message,
) {
  return yield* framed(store, threadId, message, new Map());
});

const toldCap = 2_000;
// Per server (its projection store), the roster each provider thread was last told. In
// memory, so after a restart each Cell is told once more, and a fresh provider thread (another
// provider, a handoff) is told anew. Recorded as the text is built: a turn the provider then
// refuses leaves it told until the roster changes.
const told = new WeakMap<object, Map<string, string>>();
// Per server, which provider threads of Aski's chat have already received Aski's persona. Keyed
// by `${threadId}\t${activeProviderThreadId}`, so switching Aski to another provider or model
// (or restarting / compacting) automatically delivers Aski's persona on the next turn.
const toldPersona = new WeakMap<object, Set<string>>();

const isAskiShell = (shell: OrchestrationV2ThreadShell | null): boolean =>
  shell !== null &&
  shell.lineage.parentThreadId === null &&
  (isCurrentAskiThread(shell.id) || shell.providerInstanceId === ASKI_INSTANCE_ID);

const askiPersonaNote = (
  store: object,
  threadId: ThreadId,
  activeProviderThreadId: string | null | undefined,
): string | null => {
  const seen = toldPersona.get(store) ?? new Set<string>();
  toldPersona.set(store, seen);
  const key = `${threadId}\t${activeProviderThreadId ?? ""}`;
  if (seen.has(key)) return null;
  seen.add(key);
  if (seen.size > toldCap) seen.delete(seen.values().next().value!);
  return `Stemcells, telling you, not the person: you are Aski (thread ${threadId}). Follow these instructions for the rest of this chat:\n\n${ASKI_PERSONA}`;
};

const forgetPersonaForThread = (store: object, threadId: ThreadId): void => {
  const seen = toldPersona.get(store);
  if (seen === undefined) return;
  const prefix = `${threadId}\t`;
  for (const key of seen) {
    if (key.startsWith(prefix)) seen.delete(key);
  }
};

const millisOf = (shell: OrchestrationV2ThreadShell) =>
  Math.max(
    DateTime.toEpochMillis(shell.updatedAt),
    ...[shell.latestRunStartedAt, shell.latestRunCompletedAt, shell.latestUserMessageAt].flatMap(
      (at) => (at == null ? [] : [DateTime.toEpochMillis(at)]),
    ),
  );

export const rosterThreadOf = (shell: OrchestrationV2ThreadShell): RosterThread => ({
  id: shell.id,
  title: shell.title,
  branch: shell.branch,
  status: shell.status,
  providerInstanceId: shell.providerInstanceId,
  parentThreadId: shell.lineage.parentThreadId,
  relationshipToParent: shell.lineage.relationshipToParent,
  at: millisOf(shell),
});

/** Who's here for thread `threadId`, when it changed since it was last told; else null. */
const rosterNote = Effect.fnUntraced(function* (
  store: Store & Pick<ProjectionStoreV2Shape, "getShellSnapshot">,
  threadId: ThreadId,
  repos: ReadonlyMap<string, string>,
) {
  const self = yield* store.getThreadShell(threadId);
  // A Subcell works for its Cell, which knows who's here.
  if (self === null || self.lineage.relationshipToParent === "subagent") return null;
  const repo = repos.get(self.projectId);
  const projectIds = new Set([
    self.projectId as string,
    ...[...repos].flatMap(([projectId, key]) => (key === repo ? [projectId] : [])),
  ]);
  const snapshots = yield* Effect.forEach(projectIds, (projectId) =>
    store.getShellSnapshot({
      location: "active",
      projectId: ProjectId.make(projectId),
      // A Cell the person settled is done here.
      unsettledOnly: true,
    }),
  );
  const threads = snapshots
    .flatMap((snapshot) => snapshot.threads)
    .filter((thread) => thread.archivedAt === null && thread.deletedAt === null);
  const now = DateTime.toEpochMillis(yield* DateTime.now);
  const elsewhere = repo === undefined ? [] : (elsewhereNow()?.cellsIn(repo) ?? []);
  const roster = rosterOf(rosterThreadOf(self), threads.map(rosterThreadOf), now, elsewhere);

  const signature = signatureOf(roster);
  const byThread = told.get(store) ?? new Map<string, string>();
  told.set(store, byThread);
  const key = `${threadId}\t${self.activeProviderThreadId ?? ""}`;
  if (byThread.get(key) === signature) return null;
  byThread.delete(key);
  byThread.set(key, signature);
  if (byThread.size > toldCap) byThread.delete(byThread.keys().next().value!);
  return rosterText(roster);
});

/**
 * The text thread `threadId`'s provider reads for the message that starts
 * its turn: who's here, when that changed, then the message, framed when
 * another Cell sent it.
 */
export const text = Effect.fn("Stemcells.peers.text")(function* (
  store: Store & Pick<ProjectionStoreV2Shape, "getShellSnapshot">,
  projects: Projects,
  threadId: ThreadId,
  message: Message,
) {
  if (!cellsOnTheWire()) return upstreamTextOf(message);
  const repos = yield* repoKeysOf(projects);
  const words = yield* framed(store, threadId, message, repos);
  const trimmed = words.trimStart();
  // A command (`/compact`, a provider's own) works only as the text's start.
  if (trimmed.startsWith("/")) {
    if (/^\/compact\b/i.test(trimmed)) forgetPersonaForThread(store, threadId);
    return words;
  }
  const self = yield* store.getThreadShell(threadId).pipe(Effect.orElseSucceed(() => null));
  const aski = isAskiShell(self);
  const note = aski
    ? askiPersonaNote(store, threadId, self?.activeProviderThreadId)
    : yield* rosterNote(store, threadId, repos).pipe(
        Effect.catchCause((cause) =>
          Effect.logWarning("Stemcells couldn't say who's here", cause).pipe(Effect.as(null)),
        ),
      );
  // A message the person wrote to Aski's chat that a plan was made from: Aski reads what came of it.
  const now = yield* Clock.currentTimeMillis;
  const plan =
    message.senderThreadId === undefined
      ? yield* Effect.promise(() => planForMessage(threadId, message.text, now))
      : null;
  if (plan !== null && message.id !== undefined) tieMessage(plan.plan.id, message.id);
  // What the Cells this chat started came to since: told once, with no turn of Aski's spent.
  const news = message.senderThreadId === undefined ? newsFor(threadId, now) : [];
  const notes = [
    note,
    plan === null ? null : planNote(plan.plan),
    news.length === 0 ? null : newsNote(news),
  ].filter((one) => one !== null);
  return notes.length === 0 ? words : `${notes.join("\n")}\n\nUser message:\n${words}`;
});
