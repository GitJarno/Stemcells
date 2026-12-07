import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as SqlClient from "effect/sql/SqlClient";

import { readCloseOut } from "../../../../../stemcells/closeOut/closeOut.ts";
import {
  type ProgressionTelemetry,
  type SpendSlice,
  type Surface,
  type SurfaceCounts,
  type ThreadTelemetry,
  weekStartOf,
} from "../../../../../stemcells/ledger/progression.ts";
import * as ServerConfig from "../../config.ts";
import { deriveProviderInstanceConfigMap } from "../../provider/ProviderInstanceRegistryHydration.ts";
import * as ServerSettings from "../../serverSettings.ts";
import { isKnownAskiThread } from "../aski/identity.ts";
import { ASKI_INSTANCE_ID } from "../aski/instanceId.ts";
import { EMPTY, Kept } from "../collection/kept.ts";
import { decodeMoves, movesFile } from "../disk/moves.ts";
import { costOf, readPricing } from "./spend.ts";

// What the collection takes from upstream: our state file and a read-only telemetry pass over
// upstream's projections so Colonies, Weekly Cycles, Model Strains and Surface splits work
// immediately on past history without adding upstream migrations or columns.

const decodeKept = Schema.decodeUnknownEffect(Schema.fromJsonString(Kept));
const encodeKept = Schema.encodeEffect(Schema.fromJsonString(Kept));

/** The collection's file, `collection.json` in our state folder: kept on this machine, never sent anywhere. */
export const makeCollectionFile = Effect.gen(function* () {
  const config = yield* ServerConfig.ServerConfig;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = path.join(config.stateDir, "stemcells");
  const file = path.join(folder, "collection.json");

  // No file yet is a fresh start; one that won't read is said so before it is replaced.
  const load = fs.readFileString(file).pipe(
    Effect.orElseSucceed(() => null),
    Effect.flatMap((text) =>
      text === null
        ? Effect.succeed(EMPTY)
        : decodeKept(text).pipe(
            Effect.catchCause((cause) =>
              Effect.logWarning("The collection didn't read; starting afresh", cause).pipe(
                Effect.as(EMPTY),
              ),
            ),
          ),
    ),
  );

  // Written beside and renamed into place: a crash mid-write leaves the last whole file.
  const save = Effect.fn("UpstreamCollection.save")(
    function* (kept: Kept) {
      yield* fs.makeDirectory(folder, { recursive: true });
      const temporary = `${file}.tmp`;
      yield* fs.writeFileString(temporary, yield* encodeKept(kept));
      yield* fs.rename(temporary, file);
    },
    Effect.catchCause((cause) => Effect.logWarning("Couldn't keep the collection", cause)),
  );

  return { load, save };
});

const usage = (field: string) => `json_extract(turn.payload_json, '$.turnTokenUsage.${field}')`;

const surfaceOf = (source: string | null): Surface =>
  source === "mobile" ? "mobile" : source === "web" ? "mac" : "other";

const startOfLocalDayIso = (now: number): string =>
  DateTime.formatIso(DateTime.startOf(DateTime.makeUnsafe(now), "day"));

/**
 * Builds a read-only telemetry reader for `Collection.ts`: single-pass SQLite reads on
 * `NodeSqliteClient.readOnly`, priced through `spend.ts`, plus disk offload totals.
 */
export const makeProgressionTelemetry = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const settings = yield* ServerSettings.ServerSettingsService;
  const config = yield* ServerConfig.ServerConfig;
  const fs = yield* FileSystem.FileSystem;
  const pricing = yield* readPricing.pipe(
    Effect.catchCause(() =>
      Effect.succeed({
        rates: new Map(),
        overrides: new Map(),
        aliases: new Map(),
      }),
    ),
  );

  const readDrivers = settings.getSettings.pipe(
    Effect.map(
      (current) =>
        new Map<string, string>(
          Object.entries(deriveProviderInstanceConfigMap(current)).map(([id, instance]) => [
            id,
            instance.driver,
          ]),
        ),
    ),
    Effect.orElseSucceed(() => new Map<string, string>()),
  );

  const read = Effect.fn("StemcellsProgression.readTelemetry")(function* (now: number) {
    const drivers = yield* readDrivers;
    const weekStartIso = DateTime.formatIso(DateTime.makeUnsafe(weekStartOf(now).ms));
    const todayStartIso = startOfLocalDayIso(now);

    const resolveDriver = (instanceId: string | null, fallback: string | null): string | null => {
      if (instanceId !== null && instanceId !== "") {
        return drivers.get(instanceId) ?? fallback ?? instanceId;
      }
      return fallback !== null && fallback !== "" ? fallback : null;
    };

    // 1. Per-provider & per-model spend/tokens split by all, week, and today.
    const spendRows = yield* sql<{
      readonly instanceId: string | null;
      readonly provider: string | null;
      readonly model: string | null;
      readonly fast: number;
      readonly period: "older" | "week" | "today";
      readonly inputTokens: number;
      readonly cachedInputTokens: number;
      readonly cacheCreationTokens: number;
      readonly outputTokens: number;
      readonly reasoningTokens: number;
      readonly turns: number;
    }>`
      WITH counted AS (
        SELECT
          coalesce(run.provider_instance_id, thread.provider_instance_id) AS instance_id,
          coalesce(run.provider, thread.default_provider) AS provider,
          json_extract(run.payload_json, '$.modelSelection.model') AS model,
          EXISTS (
            SELECT 1 FROM json_each(run.payload_json, '$.modelSelection.options') AS option
            WHERE json_extract(option.value, '$.id') = 'fastMode'
              AND json_extract(option.value, '$.value') = 1
          ) AS fast,
          CASE
            WHEN turn.started_at >= ${todayStartIso} THEN 'today'
            WHEN turn.started_at >= ${weekStartIso} THEN 'week'
            ELSE 'older'
          END AS period,
          coalesce(${sql.unsafe(usage("inputTokens"))}, 0) AS input_tokens,
          coalesce(${sql.unsafe(usage("cachedInputTokens"))}, 0) AS cached_input_tokens,
          coalesce(${sql.unsafe(usage("cacheCreationTokens"))}, 0) AS cache_creation_tokens,
          coalesce(${sql.unsafe(usage("outputTokens"))}, 0) AS output_tokens,
          coalesce(${sql.unsafe(usage("reasoningTokens"))}, 0) AS reasoning_tokens
        FROM orchestration_v2_projection_provider_turns AS turn
        LEFT JOIN orchestration_v2_projection_run_attempts AS attempt
          ON attempt.attempt_id = turn.run_attempt_id
        LEFT JOIN orchestration_v2_projection_runs AS run
          ON run.run_id = attempt.run_id
        JOIN orchestration_v2_projection_threads AS thread
          ON thread.thread_id = turn.thread_id
        WHERE turn.status IN ('completed', 'interrupted', 'failed', 'cancelled')
          AND coalesce(json_extract(thread.payload_json, '$.lineage.relationshipToParent'), '') <> 'subagent'
          AND json_extract(thread.payload_json, '$.lineage.sideChat') IS NOT 1
          AND coalesce(thread.provider_instance_id, '') <> ${ASKI_INSTANCE_ID}
      )
      SELECT
        instance_id AS "instanceId",
        provider,
        model,
        fast,
        period,
        sum(input_tokens) AS "inputTokens",
        sum(cached_input_tokens) AS "cachedInputTokens",
        sum(cache_creation_tokens) AS "cacheCreationTokens",
        sum(output_tokens) AS "outputTokens",
        sum(reasoning_tokens) AS "reasoningTokens",
        count(*) AS turns
      FROM counted
      GROUP BY instance_id, provider, model, fast, period
    `.pipe(NodeSqliteClient.readOnly);

    const spend: SpendSlice[] = [];
    for (const row of spendRows) {
      const driver = resolveDriver(row.instanceId, row.provider);
      if (driver === null) continue;
      const tokens = row.inputTokens + row.outputTokens;
      const costUsd =
        costOf(pricing, {
          threadId: "",
          model: row.model,
          fast: row.fast === 1,
          inputTokens: row.inputTokens,
          cachedInputTokens: row.cachedInputTokens,
          cacheCreationTokens: row.cacheCreationTokens,
          outputTokens: row.outputTokens,
          reasoningTokens: row.reasoningTokens,
          turns: row.turns,
          uncountedTurns: 0,
          subagentTurns: 0,
        }) ?? 0;
      if (tokens <= 0 && costUsd <= 0) continue;
      spend.push({ driver, model: row.model, tokens, costUsd, period: "all" });
      if (row.period === "week" || row.period === "today") {
        spend.push({ driver, model: row.model, tokens, costUsd, period: "week" });
      }
      if (row.period === "today") {
        spend.push({ driver, model: row.model, tokens, costUsd, period: "today" });
      }
    }

    // 2. User messages split by surface (Mac vs mobile) & per-thread surface activity.
    const msgRows = yield* sql<{
      readonly threadId: string;
      readonly source: string | null;
      readonly createdAt: string;
    }>`
      SELECT
        message.thread_id AS "threadId",
        json_extract(message.payload_json, '$.creationSource') AS source,
        message.created_at AS "createdAt"
      FROM orchestration_v2_projection_messages AS message
      JOIN orchestration_v2_projection_threads AS thread
        ON thread.thread_id = message.thread_id
      WHERE message.role = 'user'
        AND json_extract(message.payload_json, '$.createdBy') = 'user'
        AND coalesce(json_extract(message.payload_json, '$.creationSource'), '') <> 'server'
        AND json_extract(message.payload_json, '$.scheduledTaskId') IS NULL
        AND coalesce(json_extract(thread.payload_json, '$.lineage.relationshipToParent'), '') <> 'subagent'
        AND json_extract(thread.payload_json, '$.lineage.sideChat') IS NOT 1
        AND coalesce(thread.provider_instance_id, '') <> ${ASKI_INSTANCE_ID}
      ORDER BY message.thread_id, message.created_at
    `.pipe(NodeSqliteClient.readOnly);

    const allMsg = { mac: 0, mobile: 0, other: 0 };
    const weekMsg = { mac: 0, mobile: 0, other: 0 };
    const threadSurfaces = new Map<
      string,
      { born: Surface; last: Surface; seen: Set<Surface>; times: string[] }
    >();

    for (const row of msgRows) {
      if (isKnownAskiThread(row.threadId)) continue;
      const s = surfaceOf(row.source);
      allMsg[s] += 1;
      if (row.createdAt >= weekStartIso) weekMsg[s] += 1;
      let entry = threadSurfaces.get(row.threadId);
      if (entry === undefined) {
        entry = { born: s, last: s, seen: new Set([s]), times: [row.createdAt] };
        threadSurfaces.set(row.threadId, entry);
      } else {
        entry.last = s;
        entry.seen.add(s);
        entry.times.push(row.createdAt);
      }
    }

    // 3. Thread-level autonomy, primary model, asks, and settle precision.
    const threadRows = yield* sql<{
      readonly threadId: string;
      readonly instanceId: string | null;
      readonly provider: string | null;
      readonly model: string | null;
      readonly settledAt: string | null;
      readonly landedRuns: number;
      readonly asks: number;
      readonly answered: number;
      readonly lastAskAt: string | null;
      readonly lastReply: string | null;
    }>`
      SELECT
        thread.thread_id AS "threadId",
        coalesce(
          (
            SELECT r.provider_instance_id
            FROM orchestration_v2_projection_runs AS r
            WHERE r.thread_id = thread.thread_id
            ORDER BY r.ordinal DESC
            LIMIT 1
          ),
          thread.provider_instance_id
        ) AS "instanceId",
        thread.default_provider AS provider,
        (
          SELECT json_extract(r.payload_json, '$.modelSelection.model')
          FROM orchestration_v2_projection_runs AS r
          WHERE r.thread_id = thread.thread_id
            AND json_extract(r.payload_json, '$.modelSelection.model') IS NOT NULL
          ORDER BY r.ordinal DESC
          LIMIT 1
        ) AS model,
        CASE WHEN json_extract(thread.payload_json, '$.settledOverride') = 'settled'
          THEN json_extract(thread.payload_json, '$.settledAt')
        END AS "settledAt",
        (
          SELECT count(*)
          FROM orchestration_v2_projection_runs AS r
          WHERE r.thread_id = thread.thread_id AND r.status = 'completed'
        ) AS "landedRuns",
        (
          SELECT count(*)
          FROM orchestration_v2_projection_runtime_requests AS req
          WHERE req.thread_id = thread.thread_id
            AND coalesce(json_extract(req.payload_json, '$.responseCapability.type'), '') <> 'message'
        ) AS asks,
        (
          SELECT count(*)
          FROM orchestration_v2_projection_runtime_requests AS req
          WHERE req.thread_id = thread.thread_id
            AND req.status = 'resolved'
            AND coalesce(json_extract(req.payload_json, '$.responseCapability.type'), '') <> 'message'
        ) AS answered,
        (
          SELECT max(coalesce(req.resolved_at, req.created_at))
          FROM orchestration_v2_projection_runtime_requests AS req
          WHERE req.thread_id = thread.thread_id
            AND coalesce(json_extract(req.payload_json, '$.responseCapability.type'), '') <> 'message'
        ) AS "lastAskAt",
        (
          SELECT json_extract(msg.payload_json, '$.text')
          FROM orchestration_v2_projection_messages AS msg
          WHERE msg.thread_id = thread.thread_id
            AND msg.role = 'assistant'
            AND trim(coalesce(json_extract(msg.payload_json, '$.text'), '')) <> ''
          ORDER BY msg.created_at DESC, msg.message_id DESC
          LIMIT 1
        ) AS "lastReply"
      FROM orchestration_v2_projection_threads AS thread
      WHERE coalesce(json_extract(thread.payload_json, '$.lineage.relationshipToParent'), '') <> 'subagent'
        AND json_extract(thread.payload_json, '$.lineage.sideChat') IS NOT 1
        AND coalesce(thread.provider_instance_id, '') <> ${ASKI_INSTANCE_ID}
    `.pipe(NodeSqliteClient.readOnly);

    const threads: ThreadTelemetry[] = [];
    for (const row of threadRows) {
      if (isKnownAskiThread(row.threadId)) continue;
      const surface = threadSurfaces.get(row.threadId);
      const surfaces: Surface[] = surface === undefined ? [] : [...surface.seen];
      const settled = row.settledAt !== null;
      const oneShotSettled = settled && row.landedRuns > 0 && row.asks === 0;
      const lastDone =
        row.lastReply !== null && readCloseOut(row.lastReply).closeOut?.kind === "done";
      const turnsAfterAsk =
        row.lastAskAt === null || surface === undefined
          ? 0
          : surface.times.filter((at) => at > row.lastAskAt!).length;
      const settledAfterAnswer =
        settled &&
        row.asks > 0 &&
        row.answered > 0 &&
        turnsAfterAsk <= 1 &&
        (lastDone || row.landedRuns > 0);
      const pocketClosed = settled && surface !== undefined && surface.last === "mobile";
      const relayHandoff =
        surface !== undefined && surface.seen.has("mac") && surface.seen.has("mobile");

      threads.push({
        threadId: row.threadId,
        driver: resolveDriver(row.instanceId, row.provider),
        model: row.model,
        bornSurface: surface?.born ?? "other",
        surfaces,
        asks: row.asks,
        answered: row.answered,
        settledAfterAnswer,
        settledAt: row.settledAt,
        oneShotSettled,
        pocketClosed,
        relayHandoff,
      });
    }

    // 4. Plan limit hits (hits the dedicated partial index) & Phoenix auto-resumes.
    const limitRows = yield* sql<{
      readonly threadId: string;
      readonly at: string;
      readonly instanceId: string | null;
      readonly provider: string | null;
    }>`
      SELECT
        item.thread_id AS "threadId",
        item.created_at AS at,
        thread.provider_instance_id AS "instanceId",
        thread.default_provider AS provider
      FROM orchestration_v2_projection_turn_items AS item
      JOIN orchestration_v2_projection_threads AS thread
        ON thread.thread_id = item.thread_id
      WHERE item.type = 'error'
        AND item.status = 'failed'
        AND CASE WHEN json_valid(item.payload_json) THEN
          json_extract(item.payload_json, '$.failure.class') = 'usage_limit'
          ELSE 0 END
      ORDER BY item.created_at DESC
    `.pipe(NodeSqliteClient.readOnly);

    let allHits = 0;
    let weekHits = 0;
    let lastHitAt: string | null = null;
    let lastHitThreadId: string | null = null;
    let lastHitDriver: string | null = null;
    for (const hit of limitRows) {
      if (isKnownAskiThread(hit.threadId)) continue;
      allHits += 1;
      if (hit.at >= weekStartIso) weekHits += 1;
      if (lastHitAt === null) {
        lastHitAt = hit.at;
        lastHitThreadId = hit.threadId;
        lastHitDriver = resolveDriver(hit.instanceId, hit.provider);
      }
    }

    const phoenixRows = yield* sql<{
      readonly threadId: string;
      readonly at: string;
      readonly instanceId: string | null;
      readonly provider: string | null;
    }>`
      SELECT
        msg.thread_id AS "threadId",
        run.completed_at AS at,
        thread.provider_instance_id AS "instanceId",
        thread.default_provider AS provider
      FROM orchestration_v2_projection_messages AS msg
      JOIN orchestration_v2_projection_runs AS run
        ON run.thread_id = msg.thread_id
        AND run.status = 'completed'
        AND run.completed_at IS NOT NULL
        AND run.requested_at >= msg.created_at
      JOIN orchestration_v2_projection_threads AS thread
        ON thread.thread_id = msg.thread_id
      WHERE msg.message_id LIKE 'stemcells-continued:%'
      GROUP BY msg.message_id
      ORDER BY run.completed_at DESC
    `.pipe(NodeSqliteClient.readOnly);

    let allPhoenix = 0;
    let weekPhoenix = 0;
    let lastPhoenixAt: string | null = null;
    let lastPhoenixThreadId: string | null = null;
    let lastPhoenixDriver: string | null = null;
    for (const p of phoenixRows) {
      if (isKnownAskiThread(p.threadId)) continue;
      allPhoenix += 1;
      if (p.at >= weekStartIso) weekPhoenix += 1;
      if (lastPhoenixAt === null) {
        lastPhoenixAt = p.at;
        lastPhoenixThreadId = p.threadId;
        lastPhoenixDriver = resolveDriver(p.instanceId, p.provider);
      }
    }

    // 5. Quiet Hangar Care: bytes offloaded to external drives.
    const moved = yield* fs.readFileString(movesFile(config.stateDir)).pipe(
      Effect.flatMap(decodeMoves),
      Effect.map((kept) => ({
        movedBytes: kept.moves.reduce((sum, each) => sum + each.bytes, 0),
        movedFolders: kept.moves.length,
      })),
      Effect.orElseSucceed(() => ({ movedBytes: 0, movedFolders: 0 })),
    );

    return {
      spend,
      messages: { all: allMsg as SurfaceCounts, week: weekMsg as SurfaceCounts },
      threads,
      limits: {
        allHits,
        weekHits,
        lastHitAt,
        lastHitThreadId,
        lastHitDriver,
        allPhoenix,
        weekPhoenix,
        lastPhoenixAt,
        lastPhoenixThreadId,
        lastPhoenixDriver,
      },
      disk: moved,
    } satisfies ProgressionTelemetry;
  });

  return (now: number): Effect.Effect<ProgressionTelemetry | null> =>
    read(now).pipe(
      Effect.provideService(SqlClient.SqlClient, sql),
      Effect.catchCause(() => Effect.succeed(null)),
    );
});
