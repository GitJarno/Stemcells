// @effect-diagnostics nodeBuiltinImport:off - reads the person's global CLAUDE.md from their home folder when present.
import * as NodeOS from "node:os";

import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

import type { CompileContext, PlaceEntry } from "../../../../../stemcells/orchestrator/plan.ts";
import { firstParagraph, LINE_FILES, LINE_READ_MOST } from "../planner/lines.ts";
import * as Recall from "../recall/Recall.ts";
import { optionalProjectRoots, ProjectId } from "../upstream/planner.ts";

/** How long cached project descriptions and personal style stay fresh. */
const PROFILE_TTL_MS = 5 * 60_000;
/** How long recent Recall topics per project stay cached. */
const TOPICS_TTL_MS = 2 * 60_000;
/** Most characters taken from ~/.claude/CLAUDE.md for prompt-polishing style hints. */
const STYLE_MOST = 700;
/** Most recent Cell titles attached per project for semantic routing. */
const TOPICS_MOST = 4;
/** Most projects enriched in one compile call. */
const ENRICH_MOST = 40;

const descriptionCache = new Map<string, { readonly value: string | null; readonly at: number }>();
const topicsCache = new Map<
  string,
  { readonly value: ReadonlyArray<string>; readonly at: number }
>();
let styleCache: { readonly value: string | null; readonly at: number } | null = null;

/** Extracts the raw ProjectId from either `envId:projectId` or a bare projectId. */
function projectIdOfPlace(placeId: string): string {
  const colon = placeId.indexOf(":");
  return colon >= 0 ? placeId.slice(colon + 1) : placeId;
}

const readProjectLine = Effect.fn("AskiProfiles.readProjectLine")(function* (
  workspaceRoot: string,
  now: number,
) {
  const cached = descriptionCache.get(workspaceRoot);
  if (cached !== undefined && now - cached.at < PROFILE_TTL_MS) return cached.value;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  let found: string | null = null;
  for (const name of LINE_FILES) {
    const file = path.join(workspaceRoot, name);
    const content = yield* fs.readFileString(file).pipe(Effect.orElseSucceed(() => null));
    if (content === null) continue;
    const line = firstParagraph(content.slice(0, LINE_READ_MOST));
    if (line !== null) {
      found = line;
      break;
    }
  }
  descriptionCache.set(workspaceRoot, { value: found, at: now });
  return found;
});

const readUserStyle = Effect.fn("AskiProfiles.readUserStyle")(function* (now: number) {
  if (styleCache !== null && now - styleCache.at < PROFILE_TTL_MS) return styleCache.value;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const file = path.join(NodeOS.homedir(), ".claude", "CLAUDE.md");
  const raw = yield* fs.readFileString(file).pipe(Effect.orElseSucceed(() => null));
  const compact =
    raw === null
      ? null
      : raw
          .replace(/\r\n/g, "\n")
          .split("\n")
          .map((line) => line.trim())
          .filter((line) => line.length > 0)
          .join("\n")
          .slice(0, STYLE_MOST)
          .trim() || null;
  styleCache = { value: compact, at: now };
  return compact;
});

const readRecentTopics = Effect.fn("AskiProfiles.readRecentTopics")(function* (
  recall: Recall.Recall["Service"],
  projectId: string,
  now: number,
) {
  const cached = topicsCache.get(projectId);
  if (cached !== undefined && now - cached.at < TOPICS_TTL_MS) return cached.value;
  const answer = yield* recall
    .search({
      query: "",
      from: null,
      to: null,
      project: null,
      state: "both",
      limit: TOPICS_MOST,
      scope: { projectId },
    })
    .pipe(Effect.orElseSucceed(() => null));
  const seen = new Set<string>();
  const titles: string[] = [];
  for (const card of answer?.cards ?? []) {
    const title = card.title.trim();
    if (title.length === 0 || seen.has(title.toLowerCase())) continue;
    seen.add(title.toLowerCase());
    titles.push(title);
    if (titles.length >= TOPICS_MOST) break;
  }
  topicsCache.set(projectId, { value: titles, at: now });
  return titles;
});

/**
 * Enriches Aski's compile context with cached project summaries, recent Cell topics, and a short
 * excerpt of the person's ~/.claude/CLAUDE.md. Every enrichment is optional and never fails compile.
 */
export const enrichCompileContext = Effect.fn("AskiProfiles.enrichCompileContext")(function* (
  context: CompileContext,
) {
  const ids = context.places
    .slice(0, ENRICH_MOST)
    .map((place) => projectIdOfPlace(place.id))
    .filter((id) => id.length > 0)
    .map((id) => ProjectId.make(id));

  const rootById = yield* optionalProjectRoots(ids);
  if (rootById.size === 0) return context;
  const now = yield* Clock.currentTimeMillis;
  const recallOpt = yield* Effect.serviceOption(Recall.Recall);

  const places: PlaceEntry[] = [];
  for (const place of context.places) {
    const rawId = projectIdOfPlace(place.id);
    const root = rootById.get(rawId);
    const description =
      place.description ?? (root === undefined ? null : yield* readProjectLine(root, now));
    const recentTopics =
      place.recentTopics ??
      (Option.isSome(recallOpt) && root !== undefined
        ? yield* readRecentTopics(recallOpt.value, rawId, now)
        : []);
    places.push({
      ...place,
      ...(description !== null && description !== undefined ? { description } : {}),
      ...(recentTopics.length > 0 ? { recentTopics } : {}),
    });
  }

  const userStyle = context.userStyle ?? (yield* readUserStyle(now)) ?? undefined;
  return {
    ...context,
    places,
    ...(userStyle !== undefined ? { userStyle } : {}),
  } satisfies CompileContext;
});
