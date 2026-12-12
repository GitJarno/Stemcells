// oxlint-disable effecttsgo/node-builtin-import, effecttsgo/global-timers -- APNs speaks only HTTP/2, which the server's fetch is held from (outboundHttp.ts), so the exchange is node:http2's callbacks with a timer of their own; and Effect's Crypto has no ES256 signer.
/**
 * Apple's push service, spoken to straight from this Mac with the person's
 * own APNs key: no relay, no one else's cloud. Upstream's relay
 * (`infra/relay/src/agentActivity/ApnsClient.ts`) sends the same request;
 * this is its smallest form.
 */
import * as NodeCrypto from "node:crypto";
import * as NodeHttp2 from "node:http2";

import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import { sealTo } from "./seal.ts";

/** The person's APNs auth key: its Key ID, their Team ID, and the `.p8` file's text. */
export interface ApnsKey {
  readonly keyId: string;
  readonly teamId: string;
  readonly p8: string;
}

/** Which of Apple's two services a device's token belongs to: a development build's, or a release's. */
export type ApsEnvironment = "development" | "production";

/** Key and Team IDs are ten letters and digits; nothing else goes into a token's header. */
export const APPLE_ID = /^[A-Z0-9]{10}$/;

const ORIGINS: Readonly<Record<ApsEnvironment, string>> = {
  development: "https://api.sandbox.push.apple.com",
  production: "https://api.push.apple.com",
};

/** Whether `p8` is a private key node can sign with. */
export function readsAsKey(p8: string): boolean {
  try {
    return NodeCrypto.createPrivateKey(p8).asymmetricKeyType === "ec";
  } catch {
    return false;
  }
}

/**
 * The provider token APNs takes in place of a certificate: ES256 over the
 * key's id and the team's, issued at `issuedAt` (seconds). Apple refuses
 * one older than an hour and one renewed more than every 20 minutes.
 */
export function providerToken(key: ApnsKey, issuedAt: number): string {
  if (!APPLE_ID.test(key.keyId) || !APPLE_ID.test(key.teamId)) {
    throw new Error("An APNs Key ID and Team ID are ten letters and digits.");
  }
  const header = Buffer.from(`{"alg":"ES256","kid":"${key.keyId}"}`).toString("base64url");
  const claims = Buffer.from(`{"iss":"${key.teamId}","iat":${Math.floor(issuedAt)}}`).toString(
    "base64url",
  );
  const signature = NodeCrypto.sign("sha256", Buffer.from(`${header}.${claims}`), {
    key: key.p8,
    dsaEncoding: "ieee-p1363",
  });
  return `${header}.${claims}.${signature.toString("base64url")}`;
}

/** A push's two lines on a lock screen. */
export interface Words {
  readonly title: string;
  readonly body: string;
}

export interface Alert extends Words {
  /**
   * What Apple carries in the open: a line for the kind of push, with no word of the Cell's.
   * The phone shows it when it can't open the sealed words.
   */
  readonly cover: Words;
  /** Groups a Cell's pushes on the phone. */
  readonly threadId: string;
  /** What the phone opens on a tap, as upstream's app reads it (`notificationPayload.ts`). */
  readonly data: {
    readonly environmentId: string;
    readonly threadId: string;
    readonly deepLink: string;
  };
}

/**
 * What one push carries: an alert, the app icon's count of asks, or both. A count
 * alone sets the icon's badge without a banner or a sound.
 */
export interface Notice {
  readonly alert: Alert | null;
  readonly badge: number | null;
}

const Link = Schema.Struct({
  environmentId: Schema.String,
  threadId: Schema.String,
  deepLink: Schema.String,
});
const Lines = Schema.Struct({ title: Schema.String, body: Schema.String });

const encodePayload = Schema.encodeSync(
  Schema.fromJsonString(
    Schema.Struct({
      aps: Schema.Struct({
        alert: Schema.optionalKey(Lines),
        sound: Schema.optionalKey(Schema.String),
        "thread-id": Schema.optionalKey(Schema.String),
        badge: Schema.optionalKey(Schema.Number),
        // Hands the alert to the phone's notification extension before it shows.
        "mutable-content": Schema.optionalKey(Schema.Literal(1)),
      }),
      body: Schema.optionalKey(Link),
      sealed: Schema.optionalKey(Schema.String),
    }),
  ),
);

/** What the phone's extension opens (`modules/stemcells-edge/ios/PushSeal.swift`, `Opened`). */
const encodeSealed = Schema.encodeSync(
  Schema.fromJsonString(
    Schema.Struct({
      title: Schema.String,
      body: Schema.String,
      threadId: Schema.String,
      data: Link,
    }),
  ),
);

/**
 * The JSON Apple takes for `notice`. With `sealKey`, the phone's public key, the alert's words,
 * its group and its link travel sealed to that phone (`seal.ts`), and Apple reads only the cover.
 * Without one, a phone too old to open them gets the cover and the link, never the words.
 */
export function payloadOf({ alert, badge }: Notice, sealKey: Uint8Array | null): string {
  const counted = badge === null ? {} : { badge };
  if (alert === null) return encodePayload({ aps: counted });
  const cover = { title: alert.cover.title, body: alert.cover.body };
  if (sealKey === null) {
    return encodePayload({
      aps: { alert: cover, sound: "default", ...counted },
      // Expo hands the app `body` as the notification's data: ids for the tap, no words.
      body: alert.data,
    });
  }
  const words = encodeSealed({
    title: alert.title,
    body: alert.body,
    threadId: alert.threadId,
    data: alert.data,
  });
  return encodePayload({
    aps: { alert: cover, sound: "default", "mutable-content": 1, ...counted },
    sealed: Buffer.from(sealTo(sealKey, new TextEncoder().encode(words))).toString("base64"),
  });
}
const decodeReason = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ reason: Schema.optional(Schema.String) })),
);

/** What Apple said: its status (0 when it was never reached) and its reason, when it gave one. */
export interface Sent {
  readonly status: number;
  readonly reason: string | null;
}

const WITHIN_MS = 15_000;

/**
 * Sends one notice to one device; never throws, and settles within
 * `withinMs` whatever Apple or the network does. Tests point `origin`
 * at a server of their own.
 */
export function sendNotice(
  input: {
    readonly environment: ApsEnvironment;
    readonly token: string;
    /** The app's bundle id, which the key's team must own. */
    readonly topic: string;
    readonly providerToken: string;
    readonly notice: Notice;
    /** The phone's public key for sealed words; null for a phone that gave none. */
    readonly sealKey: Uint8Array | null;
  },
  options: { readonly origin?: string; readonly withinMs?: number } = {},
): Promise<Sent> {
  const payload = payloadOf(input.notice, input.sealKey);
  const withinMs = options.withinMs ?? WITHIN_MS;
  return new Promise((resolve) => {
    let settled = false;
    let status = 0;
    let body = "";
    const session = NodeHttp2.connect(options.origin ?? ORIGINS[input.environment]);
    const done = (sent: Sent) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      session.destroy();
      resolve(sent);
    };
    // One timer for the whole exchange: a connection that never opens, a
    // stream that never answers, and one Apple closes without a word.
    const timer = setTimeout(
      () => done({ status: 0, reason: `Apple didn't answer in ${withinMs / 1000} s` }),
      withinMs,
    );
    session.on("error", (error) => done({ status: 0, reason: error.message }));
    const request = session.request({
      ":method": "POST",
      ":path": `/3/device/${encodeURIComponent(input.token)}`,
      authorization: `bearer ${input.providerToken}`,
      "apns-topic": input.topic,
      // Apple's type for a badge too; a count alone needn't wake the phone at once.
      "apns-push-type": "alert",
      "apns-priority": input.notice.alert === null ? "5" : "10",
      "content-type": "application/json",
    });
    request.setEncoding("utf8");
    request.on("response", (headers) => {
      status = Number(headers[":status"] ?? 0);
    });
    request.on("data", (chunk: string) => {
      body += chunk;
    });
    request.on("end", () => {
      const read = decodeReason(body);
      done({ status, reason: Option.isSome(read) ? (read.value.reason ?? null) : null });
    });
    request.on("error", (error) => done({ status: 0, reason: error.message }));
    request.on("close", () =>
      done({ status, reason: status === 0 ? "Apple closed the stream" : null }),
    );
    request.end(payload);
  });
}

/** A send that may go through on a later try: Apple never reached, busy, or failing. */
export const isTransient = (sent: Sent) =>
  sent.status === 0 || sent.status === 429 || sent.status >= 500;

/** Apple's word that a token is gone for good: the phone's app was removed, or the token is wrong. */
export const isGone = (sent: Sent) =>
  sent.status === 410 || sent.reason === "BadDeviceToken" || sent.reason === "Unregistered";
