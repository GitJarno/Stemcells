import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import * as Upstream from "../upstream/claudeProfiles.ts";
import { nextRenewal, subscriptionStartOf } from "./renewal.ts";

/** A Claude instance and the profile Claude Code keeps for its account (`.claude.json`). */
export interface ClaudeProfile {
  readonly instanceId: string;
  readonly path: string;
}

export interface Renewal {
  readonly instanceId: string;
  /** The next renewal, ISO. */
  readonly renewsAt: string;
}

/** When each Claude plan on this machine renews. */
export class Renewals extends Context.Service<
  Renewals,
  { readonly read: Effect.Effect<ReadonlyArray<Renewal>> }
>()("t3/stemcells/renewals/Renewals") {}

export const make = Effect.fn("Renewals.make")(function* (
  profiles: Effect.Effect<ReadonlyArray<ClaudeProfile>>,
) {
  const fs = yield* FileSystem.FileSystem;
  // Claude Code rewrites its profile often and the default one runs to hundreds of KB.
  const seen = new Map<string, { readonly stamp: string; readonly startedAt: number | null }>();

  const startOf = Effect.fn("Renewals.startOf")(
    function* (file: string) {
      const info = yield* fs.stat(file);
      const stamp = `${Option.getOrNull(info.mtime)?.getTime() ?? "none"}:${info.size}`;
      const last = seen.get(file);
      if (last?.stamp === stamp) return last.startedAt;
      const startedAt = subscriptionStartOf(yield* fs.readFileString(file));
      seen.set(file, { stamp, startedAt });
      return startedAt;
    },
    Effect.orElseSucceed(() => null),
  );

  const read = Effect.gen(function* () {
    const now = yield* Clock.currentTimeMillis;
    const renewals: Renewal[] = [];
    for (const { instanceId, path } of yield* profiles) {
      const startedAt = yield* startOf(path);
      if (startedAt === null) continue;
      const renewsAt = DateTime.formatIso(DateTime.makeUnsafe(nextRenewal(startedAt, now)));
      renewals.push({ instanceId, renewsAt });
    }
    return renewals;
  }).pipe(Effect.withSpan("Renewals.read"));

  return { read } satisfies Renewals["Service"];
});

export const layer = Layer.effect(
  Renewals,
  Effect.gen(function* () {
    return yield* make(yield* Upstream.makeClaudeProfiles);
  }),
);
