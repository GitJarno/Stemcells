import * as Cause from "effect/Cause";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Queue from "effect/Queue";
import * as Schema from "effect/Schema";

import {
  namerOf,
  summarize,
  type DeviceKind,
  type DevicesResolution,
  type DevicesSummary,
} from "../../../../../stemcells/devices/devices.ts";
import * as UpstreamSent from "../upstream/sent.ts";
import { listen, type HeardMessage } from "./heard.ts";
import { makeStore, type SentMessage } from "./store.ts";

export class DevicesReadError extends Schema.TaggedError<DevicesReadError>()("DevicesReadError", {
  cause: Schema.Defect(),
}) {
  override get message(): string {
    return "Could not read the messages sent by device.";
  }
}

/**
 * The messages the person sent, by device, in our own SQLite file. From its first start the
 * server hears each one's device as it is sent (`upstream/sent.ts`, the send path's seam); the
 * person's messages from before are read once from upstream's records, which say whether a
 * computer or a phone sent each, and are named by `devices.json` or the devices heard since.
 */
export class Devices extends Context.Service<
  Devices,
  {
    /** The last `days` days in `timeZone`, today among them (or 24 whole hours when hourly). */
    readonly summary: (query: {
      readonly days: number;
      readonly timeZone: string;
      readonly resolution?: DevicesResolution;
    }) => Effect.Effect<DevicesSummary, DevicesReadError>;
  }
>()("t3/stemcells/devices/Devices") {}

/** The chats one read of the past takes, and the pause before the next: it never holds the server up. */
const BATCH = 20;
const PAUSE = Duration.millis(200);
const EARLIER_AFTER = Duration.seconds(30);
const RESTART_AFTER = Duration.seconds(5);
/** Heard messages are written together, at most this many at once. */
const WRITE_AT_MOST = 200;

const isoNow = Effect.map(DateTime.now, DateTime.formatIso);

export const make = Effect.fn("Devices.make")(function* (source: UpstreamSent.DevicesSource) {
  const heard = yield* Queue.unbounded<HeardMessage>();
  // Listening starts before the file opens, so nothing sent meanwhile is lost.
  const stop = listen((message) => Queue.offerUnsafe(heard, message));
  yield* Effect.addFinalizer(() => Effect.sync(stop));

  const opened = yield* source.open.pipe(Effect.flatMap(makeStore), Effect.exit);
  if (opened._tag === "Failure") {
    yield* Effect.logWarning("The devices file didn't open; no devices are kept", opened.cause);
    const cause = Cause.squash(opened.cause);
    return Devices.of({
      summary: Effect.fn("Devices.summary")(function* () {
        return yield* new DevicesReadError({ cause });
      }),
    });
  }
  const store = opened.value;

  // The first start of a build that hears devices: what was sent before it is read from upstream.
  let heardSince = yield* store.progress("heard.since");
  if (heardSince === null) {
    heardSince = yield* isoNow;
    yield* store.setProgress("heard.since", heardSince);
  }
  const before = heardSince;

  const write = Effect.gen(function* () {
    const batch = yield* Queue.takeBetween(heard, 1, WRITE_AT_MOST);
    const messages: SentMessage[] = batch.map((message) => ({
      messageId: message.messageId,
      threadId: message.threadId,
      at: message.at,
      device: message.device,
      kind: message.kind,
      surface: message.surface,
    }));
    yield* store.append(messages, yield* isoNow).pipe(
      // Kept for the next write rather than dropped.
      Effect.onError(() => Queue.offerAll(heard, batch)),
    );
  });

  const earlier = Effect.gen(function* () {
    if ((yield* store.progress("earlier.finished")) !== null) return;
    yield* source.ready;
    yield* Effect.sleep(EARLIER_AFTER);
    let cursor = (yield* store.progress("earlier.cursor")) ?? "";
    let kept = 0;
    for (;;) {
      const threadIds = yield* source.threadIdsAfter(cursor, BATCH);
      if (threadIds.length === 0) break;
      const messages = yield* source.earlierMessages(threadIds, before);
      yield* store.append(
        messages.map((message) => ({ ...message, device: null, surface: null })),
        yield* isoNow,
      );
      kept += messages.length;
      cursor = threadIds.at(-1)!;
      yield* store.setProgress("earlier.cursor", cursor);
      yield* Effect.sleep(PAUSE);
    }
    yield* store.setProgress("earlier.finished", yield* isoNow);
    yield* Effect.logInfo("Devices read the messages sent before it listened").pipe(
      Effect.annotateLogs({ messages: kept }),
    );
  });

  yield* write.pipe(
    Effect.forever,
    Effect.catchCauseIf(
      (cause) => !Cause.hasInterruptsOnly(cause),
      (cause) => Effect.logWarning("Devices stopped writing; it carries on", cause),
    ),
    Effect.andThen(Effect.sleep(RESTART_AFTER)),
    Effect.forever,
    Effect.forkScoped,
  );
  // Until the past is all in: a failed read is tried again from its cursor.
  const earlierUntilDone = (): Effect.Effect<void> =>
    earlier.pipe(
      Effect.catchCause((cause) =>
        Cause.hasInterruptsOnly(cause)
          ? Effect.interrupt
          : Effect.logWarning("Devices couldn't read the past; it tries again", cause).pipe(
              Effect.andThen(Effect.sleep(RESTART_AFTER)),
              Effect.andThen(Effect.suspend(earlierUntilDone)),
            ),
      ),
    );
  yield* Effect.forkScoped(earlierUntilDone());

  const summary = Effect.fn("Devices.summary")(
    function* (query: {
      readonly days: number;
      readonly timeZone: string;
      readonly resolution?: DevicesResolution;
    }) {
      const now = yield* Clock.currentTimeMillis;
      // A day's margin either side of the window: its first day starts in the asker's zone.
      const spanMs = query.resolution === "hour" ? 25 * 3_600_000 : (query.days + 1) * 86_400_000;
      const from = DateTime.formatIso(DateTime.makeUnsafe(now - spanMs));
      const rows = yield* store.since(from);
      const { devices, firstAt } = yield* store.overview();
      const heardByKind = new Map<DeviceKind, Set<string>>();
      for (const { device, kind } of devices) {
        const known = heardByKind.get(kind) ?? new Set<string>();
        known.add(device);
        heardByKind.set(kind, known);
      }
      return summarize({
        rows,
        name: namerOf(heardByKind, yield* source.earlierDevices),
        days: query.days,
        ...(query.resolution === undefined ? {} : { resolution: query.resolution }),
        now,
        timeZone: query.timeZone,
        heardSince: before,
        firstAt,
      });
    },
    Effect.mapError((cause) => new DevicesReadError({ cause })),
  );

  return Devices.of({ summary });
});

export const layer = Layer.effect(Devices, Effect.flatMap(UpstreamSent.makeDevicesSource, make));
