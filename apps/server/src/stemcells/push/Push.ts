import * as Cause from "effect/Cause";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Semaphore from "effect/Semaphore";
import * as Stream from "effect/Stream";

import { type Charge, lowBatteryPush } from "../../../../../stemcells/words/battery.ts";
import type { Condition } from "../needs/conditions.ts";
import type { Need } from "../needs/derive.ts";
import * as Needs from "../needs/Needs.ts";
import * as Upstream from "../upstream/push.ts";
import {
  isGone,
  isTransient,
  providerToken,
  type Alert,
  type ApnsKey,
  type ApsEnvironment,
  type Notice,
  type Sent,
} from "./apns.ts";
import {
  alertWords,
  conditionWords,
  COVERS,
  due,
  dueConditions,
  runningOut,
  TEST_WORDS,
} from "./notify.ts";

/**
 * A phone that asked for pushes: its APNs token, which of Apple's services it's on, its app's
 * bundle id, and the public key its pushes are sealed to (`seal.ts`), when its build has one.
 */
export interface Device {
  readonly token: string;
  readonly environment: ApsEnvironment;
  readonly topic: string;
  readonly label: string;
  readonly addedAt: number;
  /** An uncompressed P-256 point, in base64. */
  readonly sealKey?: string;
}

export interface PushSource {
  readonly lists: Stream.Stream<Needs.NeedsList>;
  /** This server's environment id, for the link a tap opens. */
  readonly environmentId: string;
  /** This machine's name, as the phones show it. */
  readonly machineName: Effect.Effect<string>;
  /** This machine's battery now; null without one. */
  readonly battery: Effect.Effect<Charge | null>;
  /** Whether nobody is at this Mac now (`presence/presence.ts`). */
  readonly away: Effect.Effect<boolean>;
  readonly readKey: Effect.Effect<ApnsKey | null>;
  /** Whether the key was kept: a key only this run knew would be gone after a restart. */
  readonly writeKey: (key: ApnsKey | null) => Effect.Effect<boolean>;
  readonly loadDevices: Effect.Effect<ReadonlyArray<Device>>;
  readonly saveDevices: (devices: ReadonlyArray<Device>) => Effect.Effect<void>;
  readonly send: (device: Device, providerToken: string, notice: Notice) => Effect.Effect<Sent>;
}

/**
 * What Settings shows: whether a key is set, the phones, and how the last
 * push went. Never the key; a phone's token is only an address, and is how
 * Settings removes it.
 */
export interface PushStatus {
  readonly key: { readonly keyId: string; readonly teamId: string } | null;
  readonly devices: ReadonlyArray<{
    readonly token: string;
    readonly label: string;
    readonly environment: ApsEnvironment;
    readonly addedAt: string;
    /** Whether only this phone can read what its pushes say. */
    readonly sealed: boolean;
  }>;
  readonly last: { readonly at: string; readonly ok: boolean; readonly why: string | null } | null;
}

/**
 * The person's phone hears from this Mac when a Cell needs them and they
 * aren't here: straight to Apple with their own key, nobody else's
 * service between.
 */
export class Push extends Context.Service<
  Push,
  {
    readonly status: Effect.Effect<PushStatus>;
    readonly register: (device: Omit<Device, "addedAt">) => Effect.Effect<void>;
    readonly unregister: (token: string) => Effect.Effect<void>;
    /** Whether it was kept. */
    readonly setKey: (key: ApnsKey | null) => Effect.Effect<boolean>;
    /** A push to every phone now, to see that they hear; what each said. */
    readonly test: Effect.Effect<ReadonlyArray<{ readonly label: string; readonly sent: Sent }>>;
  }
>()("t3/stemcells/push/Push") {}

/** How often waiting cards are looked at. */
const TICK = Duration.seconds(15);
/** How often the battery is read, while it could matter: it falls a percent in minutes. */
const BATTERY_EVERY_MS = 60_000;
/** A provider token serves this long: under Apple's hour, past its 20-minute floor. */
const TOKEN_FOR_MS = 45 * 60_000;
const DEVICES_MAX = 20;
const RESTART_AFTER = Duration.seconds(5);

const iso = (ms: number) => DateTime.formatIso(DateTime.makeUnsafe(ms));

export const make = Effect.fn("Push.make")(function* (
  source: PushSource,
  /** What looks at the waiting cards besides a changed list. Tests drive it by hand. */
  ticks: Stream.Stream<unknown> = Stream.tick(TICK),
) {
  let devices = yield* source.loadDevices;
  let key = yield* source.readKey;
  let token: { readonly value: string; readonly at: number } | null = null;
  let last: PushStatus["last"] = null;
  let needs: ReadonlyArray<Need> = [];
  let conditions: ReadonlyArray<Condition> = [];
  const pushed = new Set<string>();
  /** The count of asks the phones' icons last took from this Mac; null until one did. */
  let badged: number | null = null;
  /** How many Cells are flying here, as the last list said. */
  let flying = 0;
  /** This discharge's push has gone: the next waits for the machine to come off its low. */
  let lowPushed = false;
  let batteryReadAt: number | null = null;
  const sending = yield* Semaphore.make(1);

  const tokenAt = (now: number): string | null => {
    if (key === null) return null;
    if (token === null || now - token.at >= TOKEN_FOR_MS) {
      token = { value: providerToken(key, now / 1000), at: now };
    }
    return token.value;
  };

  /**
   * Sends to one phone. A token Apple doesn't know on the service the phone
   * named is tried once on the other: a release build signed for
   * development (as a build to one's own phone is) gets a sandbox token,
   * and nothing on the phone can tell.
   */
  const sendOne = Effect.fn("Push.sendOne")(function* (
    device: Device,
    signed: string,
    notice: Notice,
  ) {
    const sent = yield* source.send(device, signed, notice);
    if (sent.reason !== "BadDeviceToken") return { device, sent };
    const moved: Device = {
      ...device,
      environment: device.environment === "production" ? "development" : "production",
    };
    const again = yield* source.send(moved, signed, notice);
    return again.status === 200 ? { device: moved, sent: again } : { device, sent };
  });

  /** Sends one notice to every phone; drops the ones Apple says are gone. */
  const sendAll = Effect.fn("Push.sendAll")(function* (notice: Notice, now: number) {
    const signed = yield* Effect.try({ try: () => tokenAt(now), catch: () => null }).pipe(
      Effect.orElseSucceed(() => null),
    );
    if (signed === null) {
      if (key !== null) last = { at: iso(now), ok: false, why: "The APNs key didn't sign" };
      return [];
    }
    const results = yield* Effect.forEach(devices, (device) => sendOne(device, signed, notice), {
      concurrency: "unbounded",
    });
    // Phones Apple calls gone are dropped, and one found on its other service is kept there.
    const answered = new Map(results.map((result) => [result.device.token, result]));
    const next = devices.flatMap((device) => {
      const result = answered.get(device.token);
      if (result === undefined) return [device];
      return isGone(result.sent) ? [] : [result.device];
    });
    if (next.length !== devices.length || next.some((device, index) => device !== devices[index])) {
      devices = next;
      yield* source.saveDevices(devices);
    }
    const failed = results.find(({ sent }) => sent.status !== 200);
    last = {
      at: iso(now),
      ok: failed === undefined,
      why:
        failed === undefined
          ? null
          : (failed.sent.reason ?? `Apple answered ${failed.sent.status}`),
    };
    return results;
  });

  const alertOf = (need: Need): Alert => ({
    ...alertWords(need),
    cover: COVERS.need,
    threadId: need.threadId,
    data: {
      environmentId: source.environmentId,
      threadId: need.threadId,
      deepLink: `/threads/${encodeURIComponent(source.environmentId)}/${encodeURIComponent(need.threadId)}`,
    },
  });

  /**
   * One push a discharge, at its low, while Cells fly and nobody is here. Nothing flying and
   * nothing pushed, there is nothing to read the battery for; once pushed, it is read until
   * the machine comes off its low, so the next discharge can push again.
   */
  const lookAtBattery = Effect.fn("Push.lookAtBattery")(function* (now: number) {
    if (flying === 0 && !lowPushed) return;
    if (batteryReadAt !== null && now - batteryReadAt < BATTERY_EVERY_MS) return;
    batteryReadAt = now;
    const battery = yield* source.battery;
    if (battery === null || !runningOut(battery)) {
      lowPushed = false;
      return;
    }
    if (lowPushed || flying === 0 || !(yield* source.away)) return;
    const words = lowBatteryPush(yield* source.machineName, battery.percent, flying);
    const results = yield* sendAll(
      {
        alert: {
          ...words,
          cover: COVERS.battery,
          threadId: "stemcells-battery",
          data: { environmentId: source.environmentId, threadId: "", deepLink: "" },
        },
        badge: null,
      },
      now,
    );
    // Apple out of reach, or a key that doesn't sign: the next read tries again.
    if (!results.every(({ sent }) => isTransient(sent))) lowPushed = true;
  });

  const look = Effect.fn("Push.look")(function* () {
    const now = yield* Clock.currentTimeMillis;
    if (key === null || devices.length === 0) return;
    yield* lookAtBattery(now);
    // The icon counts every ask of this Mac's, as the phone's badge does.
    const count = needs.length;
    const waiting = due(needs, pushed, now);
    const held = dueConditions(conditions, pushed, now);
    // A card waiting while the person is here stays unpushed: if they go, it buzzes then.
    if ((waiting.length > 0 || held.length > 0) && (yield* source.away)) {
      for (const need of waiting) {
        const results = yield* sendAll({ alert: alertOf(need), badge: count }, now);
        // Apple out of reach, or a key that doesn't sign: the next look tries again.
        if (results.every(({ sent }) => isTransient(sent))) continue;
        pushed.add(need.key);
        badged = count;
      }
      // One push for a stop many Cells share, and no card: the icon's count stays as it is.
      for (const condition of held) {
        const alert = {
          ...conditionWords(condition, now),
          cover: COVERS.condition,
          threadId: condition.key,
          data: { environmentId: source.environmentId, threadId: "", deepLink: "" },
        };
        const results = yield* sendAll({ alert, badge: null }, now);
        if (!results.every(({ sent }) => isTransient(sent))) pushed.add(condition.key);
      }
    }
    // A card answered anywhere lowers the icon without a sound; a rise waits for its alert.
    if (badged !== null && count < badged) {
      const results = yield* sendAll({ alert: null, badge: count }, now);
      if (!results.every(({ sent }) => isTransient(sent))) badged = count;
    }
  });

  const onList = (list: Needs.NeedsList) =>
    Effect.sync(() => {
      needs = list.needs;
      conditions = list.conditions ?? [];
      flying = list.cells.filter((cell) => cell.stage === "working" && cell.holds === null).length;
      const live = new Set([
        ...list.needs.map((need) => need.key),
        ...conditions.map((condition) => condition.key),
      ]);
      for (const key of pushed) if (!live.has(key)) pushed.delete(key);
    });

  yield* Stream.merge(
    Stream.map(source.lists, (list) => ({ list })),
    Stream.map(ticks, () => null),
  ).pipe(
    Stream.runForEach((event) =>
      sending.withPermit(Effect.andThen(event === null ? Effect.void : onList(event.list), look())),
    ),
    Effect.catchCauseIf(
      (cause) => !Cause.hasInterruptsOnly(cause),
      (cause) => Effect.logWarning("Phone pushes stopped; they start again from the list", cause),
    ),
    Effect.andThen(Effect.sleep(RESTART_AFTER)),
    Effect.forever,
    Effect.forkScoped,
  );

  return Push.of({
    status: Effect.sync(() => ({
      key: key === null ? null : { keyId: key.keyId, teamId: key.teamId },
      devices: devices.map((device) => ({
        token: device.token,
        label: device.label,
        environment: device.environment,
        addedAt: iso(device.addedAt),
        sealed: device.sealKey !== undefined,
      })),
      last,
    })),
    register: Effect.fn("Push.register")(function* (device) {
      const now = yield* Clock.currentTimeMillis;
      const known = devices.find((each) => each.token === device.token);
      // A phone asks again each time it opens; a token keeps the service Apple took it on.
      const environment = known?.environment ?? device.environment;
      // A key stays until another replaces it: an ask that came without one (the Keychain
      // refused on that launch) leaves the phone sealed, and only Remove forgets it.
      const sealKey = device.sealKey ?? known?.sealKey;
      if (
        known?.topic === device.topic &&
        known.label === device.label &&
        known.sealKey === sealKey
      ) {
        return;
      }
      devices = [
        ...devices.filter((each) => each.token !== device.token),
        {
          ...device,
          environment,
          addedAt: known?.addedAt ?? now,
          ...(sealKey === undefined ? {} : { sealKey }),
        },
      ].slice(-DEVICES_MAX);
      yield* source.saveDevices(devices);
    }),
    unregister: Effect.fn("Push.unregister")(function* (gone) {
      if (!devices.some((device) => device.token === gone)) return;
      devices = devices.filter((device) => device.token !== gone);
      yield* source.saveDevices(devices);
    }),
    setKey: Effect.fn("Push.setKey")(function* (next) {
      const kept = yield* source.writeKey(next);
      if (kept) {
        key = next;
        token = null;
      }
      return kept;
    }),
    test: sending.withPermit(
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const results = yield* sendAll(
          {
            alert: {
              ...TEST_WORDS,
              cover: COVERS.test,
              threadId: "stemcells-test",
              data: { environmentId: source.environmentId, threadId: "", deepLink: "" },
            },
            badge: null,
          },
          now,
        );
        return results.map(({ device, sent }) => ({ label: device.label, sent }));
      }),
    ),
  });
});

export const layer = Layer.effect(
  Push,
  Effect.gen(function* () {
    const needs = yield* Needs.Needs;
    const upstream = yield* Upstream.makePushSource;
    return yield* make({ ...upstream, lists: needs.changes });
  }),
).pipe(Layer.provide(Needs.layer));
