// Usage › Devices' own SQLite file: one row per message the person sent, kept for good, and the
// few marks the service keeps of its own progress. Versioned with `PRAGMA user_version`, never
// part of upstream's database (`stemcells/docs/fork.md`, rule 3).

import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type * as SqlClient from "effect/sql/SqlClient";

import type { DeviceKind, SentRow } from "../../../../../stemcells/devices/devices.ts";

/** Each step takes the file from the version of its index to the next. A row is only inserted. */
const STEPS: ReadonlyArray<ReadonlyArray<string>> = [
  [
    `CREATE TABLE sent (
      message_id TEXT PRIMARY KEY,
      thread_id TEXT NOT NULL,
      at TEXT NOT NULL,
      device TEXT,
      kind TEXT NOT NULL,
      surface TEXT,
      recorded_at TEXT NOT NULL
    )`,
    `CREATE INDEX sent_at_idx ON sent(at)`,
    `CREATE TRIGGER sent_never_changes BEFORE UPDATE ON sent
      BEGIN SELECT RAISE(ABORT, 'a sent message is never changed'); END`,
    `CREATE TRIGGER sent_never_leaves BEFORE DELETE ON sent
      BEGIN SELECT RAISE(ABORT, 'a sent message is never deleted'); END`,
    `CREATE TABLE progress (name TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  ],
];

/** A message as the store keeps it. `device` and `surface` are null for one read from before. */
export interface SentMessage {
  readonly messageId: string;
  readonly threadId: string;
  readonly at: string;
  readonly device: string | null;
  readonly kind: DeviceKind;
  readonly surface: string | null;
}

/** What the service remembers of its own work, beside the messages. */
export type Progress = "heard.since" | "earlier.cursor" | "earlier.finished";

/** The file was written by a newer build, whose schema this one doesn't know. */
export class DevicesNewerError extends Schema.TaggedError<DevicesNewerError>()(
  "DevicesNewerError",
  { version: Schema.Number, known: Schema.Number },
) {
  override get message(): string {
    return `The devices file is at version ${this.version}; this build knows ${this.known}.`;
  }
}

export type Store = Effect.Success<ReturnType<typeof makeStore>>;

export const makeStore = Effect.fn("DevicesStore.make")(function* (sql: SqlClient.SqlClient) {
  yield* sql`PRAGMA busy_timeout = 5000`;
  const version =
    (yield* sql<{ readonly user_version: number }>`PRAGMA user_version`)[0]?.user_version ?? 0;
  if (version > STEPS.length) {
    return yield* new DevicesNewerError({ version, known: STEPS.length });
  }
  yield* sql`PRAGMA journal_mode = WAL`;
  yield* sql`PRAGMA synchronous = NORMAL`;
  for (let step = version; step < STEPS.length; step++) {
    yield* sql.withTransaction(
      Effect.gen(function* () {
        for (const statement of STEPS[step]!) yield* sql.unsafe(statement);
        yield* sql.unsafe(`PRAGMA user_version = ${step + 1}`);
      }),
    );
  }

  /** Keeps the messages the file doesn't hold yet: the first word on a message stands. */
  const append = Effect.fn("DevicesStore.append")(function* (
    messages: ReadonlyArray<SentMessage>,
    recordedAt: string,
  ) {
    if (messages.length === 0) return;
    yield* sql.withTransaction(
      Effect.forEach(
        messages,
        (message) => sql`
          INSERT OR IGNORE INTO sent (
            message_id, thread_id, at, device, kind, surface, recorded_at
          ) VALUES (
            ${message.messageId}, ${message.threadId}, ${message.at}, ${message.device},
            ${message.kind}, ${message.surface}, ${recordedAt}
          )
        `,
        { discard: true },
      ),
    );
  });

  /** The messages sent at or after `from`. */
  const since = Effect.fn("DevicesStore.since")(function* (from: string) {
    return yield* sql<SentRow>`
      SELECT at, device, kind FROM sent WHERE at >= ${from} ORDER BY at
    `;
  });

  /** Every device heard, by kind, and when the first message kept was sent. */
  const overview = Effect.fn("DevicesStore.overview")(function* () {
    const devices = yield* sql<{ readonly device: string; readonly kind: DeviceKind }>`
      SELECT DISTINCT device, kind FROM sent WHERE device IS NOT NULL
    `;
    const first = yield* sql<{ readonly at: string | null }>`SELECT MIN(at) AS at FROM sent`;
    return { devices, firstAt: first[0]?.at ?? null };
  });

  const progress = Effect.fn("DevicesStore.progress")(function* (name: Progress) {
    const rows = yield* sql<{ readonly value: string }>`
      SELECT value FROM progress WHERE name = ${name}
    `;
    return rows[0]?.value ?? null;
  });

  const setProgress = Effect.fn("DevicesStore.setProgress")(function* (
    name: Progress,
    value: string,
  ) {
    yield* sql`
      INSERT INTO progress (name, value) VALUES (${name}, ${value})
      ON CONFLICT(name) DO UPDATE SET value = excluded.value
    `;
  });

  return { append, since, overview, progress, setProgress };
});
