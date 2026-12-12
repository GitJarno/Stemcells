import * as NodeOS from "node:os";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";

import * as ServerConfig from "../../config.ts";
import * as DirectEndpoints from "../../environment/DirectEndpoints.ts";
import type * as ServerEnvironment from "../../environment/ServerEnvironment.ts";
import { onMarkPath } from "./tailscale.ts";

// SSH discovery runs on client connect. Only Firefox profile locks need hostname aliases.
const interfaceAddresses = Layer.succeed(
  HostProcess.Addresses,
  Effect.sync(
    () =>
      new Set(
        Object.values(NodeOS.networkInterfaces()).flatMap(
          (entries) => entries?.map((entry) => entry.address) ?? [],
        ),
      ),
  ),
);

// Upstream names this computer's Tailscale address to clients only behind its own Tailscale
// switch, which relaunches the app. Phones over Tailscale are ours (`tailscale/StemcellsTailscale.ts`):
// while they're on, every client is told the address too, and saves it as one more way here.

/**
 * Upstream's `make`, told the Tailscale address whenever the person's mark is on, over the
 * server environment upstream's own layer is given (`make` reads the environment's id).
 */
export const directEndpoints = <E, R>(
  make: typeof DirectEndpoints.make,
  environment: Layer.Layer<ServerEnvironment.ServerEnvironment, E, R>,
) =>
  Layer.effect(
    DirectEndpoints.DirectEndpoints,
    Effect.gen(function* () {
      const config = yield* ServerConfig.ServerConfig;
      const asConfigured = yield* make;
      if (config.tailscaleServeEnabled) return asConfigured;
      const withServe = yield* make.pipe(
        Effect.provideService(ServerConfig.ServerConfig, {
          ...config,
          tailscaleServeEnabled: true,
        }),
      );
      const fs = yield* FileSystem.FileSystem;
      const mark = yield* onMarkPath;
      // Off, Tailscale isn't asked at all: the Mac App Store's can prompt for access when run.
      const on = fs.exists(mark).pipe(Effect.orElseSucceed(() => false));
      const current = Effect.map(on, (isOn) => (isOn ? withServe : asConfigured));
      return DirectEndpoints.DirectEndpoints.of({
        resolveAvailable: Effect.fn("StemcellsDirectEndpoints.resolveAvailable")(function* () {
          return yield* (yield* current).resolveAvailable();
        }),
        resolve: Effect.fn("StemcellsDirectEndpoints.resolve")(function* () {
          return yield* (yield* current).resolve();
        }),
      });
    }),
  ).pipe(Layer.provide(environment), Layer.merge(interfaceAddresses));
