import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { HttpRouter, HttpServerResponse } from "effect/http";

import {
  ASKI_CURRENT_PATH,
  ASKI_ENSURE_PATH,
  ASKI_FRESH_PATH,
} from "../../../../../stemcells/aski/show.ts";
import { currentAskiThreadId, pastAskiThreadIds } from "./identity.ts";
import * as AskiFresh from "../upstream/askiFresh.ts";
import * as UpstreamDisk from "../upstream/disk.ts";

// POST /api/stemcells/aski/fresh: a fresh Aski chat, `{ threadId }`; the one before settles.
// POST /api/stemcells/aski/ensure: Aski's active chat, creating one on a real provider if none exists.
// GET /api/stemcells/aski/current: `{ threadId, past }` for the server's recorded Aski role.

const NO_STORE = { "cache-control": "private, no-store" };

const freshRoute = Effect.gen(function* () {
  const aski = yield* AskiFresh.AskiFresh;
  return yield* aski.fresh.pipe(
    Effect.map((made) => HttpServerResponse.jsonUnsafe(made, { headers: NO_STORE })),
    Effect.catchTags({
      AskiFreshError: (error) =>
        Effect.succeed(
          HttpServerResponse.text(error.message, {
            status: error.reason === "no-aski" || error.reason === "no-provider" ? 409 : 500,
            headers: NO_STORE,
          }),
        ),
    }),
  );
});

const ensureRoute = Effect.gen(function* () {
  const aski = yield* AskiFresh.AskiFresh;
  return yield* aski.ensure.pipe(
    Effect.map((made) => HttpServerResponse.jsonUnsafe(made, { headers: NO_STORE })),
    Effect.catchTags({
      AskiFreshError: (error) =>
        Effect.succeed(
          HttpServerResponse.text(error.message, {
            status: error.reason === "no-aski" || error.reason === "no-provider" ? 409 : 500,
            headers: NO_STORE,
          }),
        ),
    }),
  );
});

const currentRoute = Effect.sync(() =>
  HttpServerResponse.jsonUnsafe(
    { threadId: currentAskiThreadId(), past: pastAskiThreadIds() },
    { headers: NO_STORE },
  ),
);

export const routes = HttpRouter.use((router) =>
  Effect.gen(function* () {
    const aski = yield* AskiFresh.AskiFresh;
    yield* router.add(
      "POST",
      ASKI_FRESH_PATH,
      UpstreamDisk.withOperateAccess(
        freshRoute.pipe(Effect.provideService(AskiFresh.AskiFresh, aski)),
      ),
    );
    yield* router.add(
      "POST",
      ASKI_ENSURE_PATH,
      UpstreamDisk.withOperateAccess(
        ensureRoute.pipe(Effect.provideService(AskiFresh.AskiFresh, aski)),
      ),
    );
    yield* router.add("GET", ASKI_CURRENT_PATH, UpstreamDisk.withReadAccess(currentRoute));
  }),
);

export const layer = routes.pipe(Layer.provide(AskiFresh.layer));
