import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";

import * as ProviderInstanceRegistry from "../../provider/ProviderInstanceRegistry.ts";
import * as ProviderRegistry from "../../provider/ProviderRegistry.ts";
import type { ClaudeLogin } from "../limitResume/login.ts";
import { makeInstanceLogins } from "./limitResume.ts";

const CLAUDE = ProviderDriverKind.make("claudeAgent");

/** What a login changed outside the app takes from upstream: the live instances, and their refresh. */
export interface ClaudeLoginSource {
  /** The platform the server runs on. */
  readonly platform: string;
  /** Each enabled Claude instance's login, by instance id. */
  readonly logins: Effect.Effect<ReadonlyMap<string, ClaudeLogin>>;
  /** Reads the instance's account and limits afresh, as Settings' refresh does, its caches dropped. */
  readonly refresh: (instanceId: string) => Effect.Effect<void>;
}

export const makeClaudeLoginSource = Effect.gen(function* () {
  const instances = yield* ProviderInstanceRegistry.ProviderInstanceRegistry;
  const providers = yield* ProviderRegistry.ProviderRegistry;
  const configured = yield* makeInstanceLogins;

  const logins = Effect.gen(function* () {
    const live = new Set(
      (yield* instances.listInstances)
        .filter((instance) => instance.enabled && instance.driverKind === CLAUDE)
        .map((instance) => String(instance.instanceId)),
    );
    const byId = new Map<string, ClaudeLogin>();
    for (const [id, { login }] of yield* configured) {
      if (login !== null && live.has(id)) byId.set(id, login);
    }
    return byId;
  });

  const refresh = Effect.fn("ClaudeLoginRefresh.refresh")(function* (instanceId: string) {
    const instance = yield* instances.getInstance(ProviderInstanceId.make(instanceId));
    if (instance === undefined) return;
    yield* instance.invalidateCaches ?? Effect.void;
    yield* providers.refreshInstance(instance.instanceId);
  });

  return {
    platform: yield* HostProcess.Platform,
    logins,
    refresh,
  } satisfies ClaudeLoginSource;
});
