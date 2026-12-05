import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { McpServerIcons } from "../../mcp/McpServerIcons.ts";

// Upstream's MCP server icons ask each server the person configured, and its registrable domain,
// for a favicon as soon as Settings › Tools lists it, and a signed-in server for the icon it
// advertises: hosts the person never asked the app to contact (`seams.md`, No favicon fetched).

/**
 * Upstream's icon lookup, answering none: Tools and sign-in cards show their own glyph. server.ts
 * hands it upstream's tag, so the import upstream's line used stays upstream's.
 */
export const noMcpServerIcons = (service: typeof McpServerIcons): Layer.Layer<McpServerIcons> =>
  Layer.succeed(
    service,
    service.of({ iconFor: Effect.fn("McpServerIcons.iconFor")(() => Effect.undefined) }),
  );
