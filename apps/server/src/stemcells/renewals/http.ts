import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { HttpRouter, HttpServerResponse } from "effect/http";

import * as UpstreamDisk from "../upstream/disk.ts";
import * as Renewals from "./Renewals.ts";

// GET /api/stemcells/plans/renewals: when each enabled Claude instance's plan renews next, for
// the plan card's "Renews Dec 29". Read from each account's own profile on this machine.

export const RENEWALS_PATH = "/api/stemcells/plans/renewals";

const route = Effect.gen(function* () {
  const renewals = yield* Renewals.Renewals;
  return HttpServerResponse.jsonUnsafe(
    { renewals: yield* renewals.read },
    { headers: { "cache-control": "private, no-store" } },
  );
});

/** The route, on whatever `Renewals` is provided. */
export const routes = HttpRouter.use((router) =>
  Effect.gen(function* () {
    const renewals = yield* Renewals.Renewals;
    yield* router.add(
      "GET",
      RENEWALS_PATH,
      UpstreamDisk.withReadAccess(route.pipe(Effect.provideService(Renewals.Renewals, renewals))),
    );
  }),
);

export const layer = routes.pipe(Layer.provide(Renewals.layer));
