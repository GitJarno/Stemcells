import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

import { isTimeZone, type DevicesResolution } from "../../../../../stemcells/devices/devices.ts";
import { withReadAccess } from "../upstream/disk.ts";
import * as Devices from "./Devices.ts";

// GET /api/stemcells/devices?days=30&tz=Europe/Helsinki: the messages the person sent over the
// last `days` days, by device and by day in the asker's time zone. Read only.

const DEVICES_PATH = "/api/stemcells/devices";
const MOST_DAYS = 366;

const devicesRoute = Effect.gen(function* () {
  const devices = yield* Devices.Devices;
  const url = HttpServerRequest.toURL(yield* HttpServerRequest.HttpServerRequest);
  const param = (name: string) =>
    Option.getOrNull(Option.map(url, (each) => each.searchParams.get(name)));
  const days = Number(param("days") ?? "30");
  const timeZone = param("tz") ?? "UTC";
  const rawResolution = param("resolution");
  if (rawResolution !== null && rawResolution !== "day" && rawResolution !== "hour") {
    return HttpServerResponse.text(`Expected "resolution" to be "day" or "hour".`, { status: 400 });
  }
  const resolution: DevicesResolution = rawResolution ?? "day";
  if (!Number.isInteger(days) || days < 1 || days > MOST_DAYS) {
    return HttpServerResponse.text(`Expected "days" from 1 to ${MOST_DAYS}.`, { status: 400 });
  }
  if (!isTimeZone(timeZone)) {
    return HttpServerResponse.text(`Expected an IANA time zone in "tz".`, { status: 400 });
  }
  const summary = yield* devices.summary({ days, timeZone, resolution });
  return HttpServerResponse.jsonUnsafe(summary, {
    headers: { "cache-control": "private, no-store" },
  });
}).pipe(
  Effect.catchTags({
    DevicesReadError: () =>
      Effect.succeed(HttpServerResponse.text("Could not read devices.", { status: 503 })),
  }),
);

export const layer = HttpRouter.use((router) =>
  Effect.gen(function* () {
    const devices = yield* Devices.Devices;
    yield* router.add(
      "GET",
      DEVICES_PATH,
      withReadAccess(devicesRoute.pipe(Effect.provideService(Devices.Devices, devices))),
    );
  }),
).pipe(Layer.provide(Devices.layer));
