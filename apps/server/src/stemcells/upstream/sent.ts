/**
 * What Usage › Devices takes from upstream: each message a client sends, with the client's own
 * account of where it runs, as `ws.ts` accepts it (its one seam); and the person's messages from
 * before, as upstream's projection keeps them. Read only: no write to upstream's database, and no
 * words of a message read.
 */
import type { OrchestrationV2Command } from "@t3tools/contracts";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Clock from "effect/Clock";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import type { PlatformError } from "effect/PlatformError";
import type * as Scope from "effect/Scope";
import * as SqlClient from "effect/sql/SqlClient";
import type { SqlError } from "effect/sql/SqlError";

import {
  deviceOf,
  isPersons,
  type DeviceKind,
  type EarlierDevice,
} from "../../../../../stemcells/devices/devices.ts";
import * as ServerConfig from "../../config.ts";
import * as ServerRuntimeStartup from "../../serverRuntimeStartup.ts";
import { hear } from "../devices/heard.ts";
import { openLedgerFile, readThreadIdsAfter } from "./ledger.ts";

/**
 * `ws.ts`: a client's command was accepted, and isn't a resend of one already taken. A message
 * the person typed is noted with the device its connection named (`readClientAnalyticsProps`).
 */
export const heard = (
  command: OrchestrationV2Command,
  props: Readonly<Record<string, unknown>>,
): Effect.Effect<void> =>
  command.type !== "message.dispatch" || !isPersons(command)
    ? Effect.void
    : Effect.flatMap(Clock.currentTimeMillis, (now) =>
        Effect.sync(() => {
          const device = deviceOf(props);
          if (device === null) return;
          hear({
            messageId: command.messageId,
            threadId: command.threadId,
            at: DateTime.formatIso(DateTime.makeUnsafe(now)),
            ...device,
          });
        }),
      );

/**
 * `ws.ts`: a client launched a Cell, and this isn't a retry of a launch already taken. Its first
 * message, when it has one, is the person's, as `heard` keeps it. A launch that named no message
 * id is kept by its command's.
 */
export const launched = (
  input: {
    readonly commandId: string;
    readonly initialMessage?:
      | { readonly messageId?: string | undefined; readonly context?: unknown }
      | undefined;
  },
  result: { readonly threadId: string },
  props: Readonly<Record<string, unknown>>,
): Effect.Effect<void> => {
  const first = input.initialMessage;
  return first === undefined || !isPersons({ context: first.context })
    ? Effect.void
    : Effect.flatMap(Clock.currentTimeMillis, (now) =>
        Effect.sync(() => {
          const device = deviceOf(props);
          if (device === null) return;
          hear({
            messageId: first.messageId ?? input.commandId,
            threadId: result.threadId,
            at: DateTime.formatIso(DateTime.makeUnsafe(now)),
            ...device,
          });
        }),
      );
};

/** One of the person's messages from before the server listened: where it came from, not what it said. */
export interface EarlierMessage {
  readonly messageId: string;
  readonly threadId: string;
  readonly at: string;
  readonly kind: DeviceKind;
}

interface MessageRow {
  readonly messageId: string;
  readonly threadId: string;
  readonly createdAt: string;
  /** The message's record without its words, attachments or context records. */
  readonly marksJson: string;
}

/**
 * These chats' messages from the person sent before `before`, by their thread index. The app
 * says where each came from (`creationSource`): `web` is a computer's app, `mobile` a phone's;
 * a message from anywhere else (an import, a Cell, a schedule) isn't one the person sent from a
 * device here.
 */
export const readEarlierMessages = Effect.fn("StemcellsSent.readEarlierMessages")(function* (
  threadIds: ReadonlyArray<string>,
  before: string,
) {
  if (threadIds.length === 0) return [];
  const sql = yield* SqlClient.SqlClient;
  const rows = yield* sql<MessageRow>`
    SELECT
      message_id AS "messageId",
      thread_id AS "threadId",
      created_at AS "createdAt",
      json_remove(payload_json, '$.text', '$.attachments', '$.context.records') AS "marksJson"
    FROM orchestration_v2_projection_messages
    WHERE ${sql.and([
      sql.in("thread_id", threadIds),
      sql`role = 'user'`,
      sql`streaming = 0`,
      sql`created_at < ${before}`,
    ])}
  `.pipe(NodeSqliteClient.readOnly);
  return rows.flatMap((row): EarlierMessage[] => {
    const marks: Record<string, unknown> = JSON.parse(row.marksJson);
    const kind =
      marks.creationSource === "mobile"
        ? "mobile"
        : marks.creationSource === "web"
          ? "computer"
          : null;
    if (kind === null || marks.createdBy !== "user" || !isPersons(marks)) return [];
    return [{ messageId: row.messageId, threadId: row.threadId, at: row.createdAt, kind }];
  });
});

/** What the Devices service takes from upstream, beside the send path's seam. */
export interface DevicesSource {
  /** Done once the server takes commands. */
  readonly ready: Effect.Effect<void>;
  /** Our own SQLite file, open while the scope is. */
  readonly open: Effect.Effect<SqlClient.SqlClient, SqlError | PlatformError, Scope.Scope>;
  readonly threadIdsAfter: (after: string, limit: number) => Effect.Effect<ReadonlyArray<string>>;
  readonly earlierMessages: (
    threadIds: ReadonlyArray<string>,
    before: string,
  ) => Effect.Effect<ReadonlyArray<EarlierMessage>>;
  /** The person's names for the devices of a time before the server heard any. */
  readonly earlierDevices: Effect.Effect<ReadonlyArray<EarlierDevice>>;
}

const isEarlierDevice = (value: unknown): value is EarlierDevice =>
  typeof value === "object" &&
  value !== null &&
  "kind" in value &&
  (value.kind === "computer" || value.kind === "mobile") &&
  "until" in value &&
  typeof value.until === "string" &&
  Number.isFinite(Date.parse(value.until)) &&
  "device" in value &&
  typeof value.device === "string" &&
  value.device.trim() !== "";

/** `devices.json`'s `earlier` entries that read as one; none when the file is missing or isn't JSON. */
function earlierDevicesOf(words: string): ReadonlyArray<EarlierDevice> {
  try {
    const read: unknown = JSON.parse(words);
    const earlier =
      typeof read === "object" && read !== null && "earlier" in read ? read.earlier : null;
    return Array.isArray(earlier) ? earlier.filter(isEarlierDevice) : [];
  } catch {
    return [];
  }
}

export const makeDevicesSource = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const startup = yield* ServerRuntimeStartup.ServerRuntimeStartup;
  const config = yield* ServerConfig.ServerConfig;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = path.join(config.stateDir, "stemcells");
  return {
    ready: startup.awaitCommandReady.pipe(Effect.orDie),
    open: fs
      .makeDirectory(folder, { recursive: true })
      .pipe(Effect.andThen(openLedgerFile(path.join(folder, "sent.sqlite")))),
    threadIdsAfter: (after, limit) =>
      readThreadIdsAfter(after, limit).pipe(
        Effect.provideService(SqlClient.SqlClient, sql),
        Effect.orDie,
      ),
    earlierMessages: (threadIds, before) =>
      readEarlierMessages(threadIds, before).pipe(
        Effect.provideService(SqlClient.SqlClient, sql),
        Effect.orDie,
      ),
    earlierDevices: fs.readFileString(path.join(folder, "devices.json")).pipe(
      Effect.map(earlierDevicesOf),
      Effect.orElseSucceed(() => []),
    ),
  } satisfies DevicesSource;
});
