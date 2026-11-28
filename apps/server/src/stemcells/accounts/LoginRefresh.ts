import * as Cause from "effect/Cause";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Stream from "effect/Stream";

import { loginKey, readLoginMark, type ClaudeLogin } from "../limitResume/login.ts";
import * as Upstream from "../upstream/claudeLoginRefresh.ts";
import { watchLoginMarks, type LoginMarks } from "./loginChanges.ts";

/**
 * A Claude login changed outside the app (`/login` or `claude auth login` in a terminal) shows
 * within seconds instead of upstream's five minutes: every instance on that login reads its
 * account and limits afresh. Aski's instance and the default one share `~/.claude`.
 */

/** How often each login's mark is read: attributes and an mtime, a few milliseconds. */
const EVERY = Duration.seconds(12);
const RESTART_AFTER = Duration.seconds(5);

export const make = Effect.fn("ClaudeLoginRefresh.make")(function* (
  source: Upstream.ClaudeLoginSource,
  marks: LoginMarks<ClaudeLogin> = watchLoginMarks((login) =>
    readLoginMark(login, source.platform),
  ),
  /** What starts each look. Tests drive it by hand. */
  ticks: Stream.Stream<unknown> = Stream.tick(EVERY),
) {
  const look = Effect.gen(function* () {
    const byInstance = yield* source.logins;
    const logins = new Map<string, ClaudeLogin>();
    const instances = new Map<string, Array<string>>();
    for (const [instanceId, login] of byInstance) {
      const key = loginKey(login);
      logins.set(key, login);
      instances.set(key, [...(instances.get(key) ?? []), instanceId]);
    }
    // Each read ends within its child's own timeout, and the next look waits for it.
    const moved = yield* Effect.promise(() => marks.moved(logins));
    const refreshed = moved.flatMap((key) => instances.get(key) ?? []);
    if (refreshed.length === 0) return;
    yield* Effect.logInfo("A Claude sign-in changed; its accounts read again", {
      instances: refreshed.length,
    });
    yield* Effect.forEach(refreshed, source.refresh, { concurrency: "unbounded", discard: true });
  });

  yield* Stream.runForEach(ticks, () => look).pipe(
    Effect.catchCauseIf(
      (cause) => !Cause.hasInterruptsOnly(cause),
      (cause) => Effect.logWarning("Watching the Claude sign-ins stopped; it starts again", cause),
    ),
    Effect.andThen(Effect.sleep(RESTART_AFTER)),
    Effect.forever,
    Effect.forkScoped,
  );
});

export const layer = Layer.effectDiscard(Effect.flatMap(Upstream.makeClaudeLoginSource, make));
