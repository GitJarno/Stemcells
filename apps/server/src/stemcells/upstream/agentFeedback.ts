import type { ServerSettings } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Stream from "effect/Stream";

import { ServerSettingsService } from "../../serverSettings.ts";

// Upstream's Agent feedback has agents send reports to T3's team: the `t3_feedback` tool, and a
// line in each turn's instructions asking for them. Stemcells reports on the person to no one, so
// every read of the server's settings says it is off, whatever the settings file holds, and the
// server's descriptor says it has none (`ServerEnvironment.ts`), so no client offers the switch.

const off = (settings: ServerSettings): ServerSettings =>
  settings.agentFeedback.mode === "off"
    ? settings
    : { ...settings, agentFeedback: { ...settings.agentFeedback, mode: "off" } };

type Settings = ServerSettingsService["Service"];

/** Upstream's settings service, with Agent feedback off for every reader. */
export const noAgentFeedback = <E, R>(settings: Layer.Layer<ServerSettingsService, E, R>) =>
  Layer.effect(
    ServerSettingsService,
    Effect.map(ServerSettingsService, (service) => {
      const withSettingsSnapshot: Settings["withSettingsSnapshot"] = (use) =>
        service.withSettingsSnapshot((current) => use(off(current)));
      return ServerSettingsService.of({
        ...service,
        getSettings: Effect.map(service.getSettings, off),
        updateSettings: Effect.fn("NoAgentFeedback.updateSettings")(function* (
          ...args: Parameters<Settings["updateSettings"]>
        ) {
          return off(yield* service.updateSettings(...args));
        }),
        updateProviderInstance: Effect.fn("NoAgentFeedback.updateProviderInstance")(function* (
          ...args: Parameters<Settings["updateProviderInstance"]>
        ) {
          return off(yield* service.updateProviderInstance(...args));
        }),
        updateProjectMcpServer: Effect.fn("NoAgentFeedback.updateProjectMcpServer")(function* (
          ...args: Parameters<Settings["updateProjectMcpServer"]>
        ) {
          return off(yield* service.updateProjectMcpServer(...args));
        }),
        withSettingsSnapshot,
        get streamChanges() {
          return Stream.map(service.streamChanges, off);
        },
        get subscribeChanges() {
          return Effect.map(service.subscribeChanges, Stream.map(off));
        },
      });
    }),
  ).pipe(Layer.provide(settings));
