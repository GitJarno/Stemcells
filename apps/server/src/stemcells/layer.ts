import * as Layer from "effect/Layer";

import * as ClaudeLoginRefresh from "./accounts/LoginRefresh.ts";
import * as ArcsHttp from "./arcs/http.ts";
import * as AskiCompileHttp from "./aski/compileHttp.ts";
import * as AskiHttp from "./aski/http.ts";
import * as AskiIdentity from "./upstream/askiIdentity.ts";
import * as AsksHttp from "./asks/http.ts";
import * as AttachmentsHttp from "./attachments/http.ts";
import * as AutonomyHttp from "./autonomy/http.ts";
import * as CollectionHttp from "./collection/http.ts";
import * as DevicesHttp from "./devices/http.ts";
import * as DiskHttp from "./disk/http.ts";
import * as DiskAutoPrepare from "./upstream/diskAutoPrepare.ts";
import * as LedgerHttp from "./ledger/http.ts";
import * as LimitResumeHttp from "./limitResume/http.ts";
import * as Look from "./look/publish.ts";
import * as NeedsHttp from "./needs/http.ts";
import * as OnTheWire from "./peers/onTheWire.ts";
import * as PeersHttp from "./peers/http.ts";
import * as PlannerHttp from "./planner/http.ts";
import * as RenewalsHttp from "./renewals/http.ts";
import * as PresenceHttp from "./presence/http.ts";
import * as PushHttp from "./push/http.ts";
import * as RecallHttp from "./recall/http.ts";
import * as AskiTools from "./upstream/askiTools.ts";
import * as ClaudeSetup from "./upstream/claudeSetup.ts";
import * as ReadScope from "./upstream/readScope.ts";
import * as Privacy from "./privacy/telemetry.ts";
import * as Defaults from "./defaults/defaults.ts";
import * as DirectEndpoints from "./upstream/directEndpoints.ts";
import * as SpendHttp from "./spend/http.ts";
import * as TailscaleHttp from "./tailscale/http.ts";
import * as ModelList from "./upstream/modelList.ts";
import * as Triage from "./upstream/triage.ts";
import * as McpIcons from "./upstream/mcpServerIcons.ts";

// Everything Stemcells adds to the server, mounted by one line in server.ts. Each module
// says what it adds.

const askiLayer = AskiHttp.layer.pipe(Layer.provideMerge(AskiIdentity.layer));

export const layer = Layer.mergeAll(
  ArcsHttp.layer,
  AskiCompileHttp.layer,
  askiLayer,
  AsksHttp.layer,
  AttachmentsHttp.layer,
  ClaudeSetup.layer,
  AutonomyHttp.layer,
  CollectionHttp.layer,
  DevicesHttp.layer,
  DiskHttp.layer,
  DiskAutoPrepare.layer,
  LedgerHttp.layer,
  PresenceHttp.layer,
  PushHttp.layer,
  NeedsHttp.layer,
  PlannerHttp.layer,
  RenewalsHttp.layer,
  RecallHttp.layer,
  LimitResumeHttp.layer,
  PeersHttp.layer,
  OnTheWire.layer,
  ReadScope.layer,
  AskiTools.layer,
  SpendHttp.layer,
  TailscaleHttp.layer,
  Look.layer,
  Defaults.layer,
  Privacy.layer,
  ClaudeLoginRefresh.layer,
);

/** The analytics service server.ts provides in place of upstream's: records nothing. */
export const analytics = Privacy.analytics;

/** The model list server.ts provides in place of upstream's: the bundled one, never fetched. */
export const modelList = ModelList.bundledModelList;

/** The triage service server.ts provides in place of upstream's: prepares nothing. */
export const triage = Triage.noTriage;

/** The MCP server icons server.ts provides in place of upstream's (it hands the tag): none. */
export const mcpServerIcons = McpIcons.noMcpServerIcons;

/** The addresses server.ts gives clients: upstream's, and the Tailscale one while phones use it. */
export const directEndpoints = DirectEndpoints.directEndpoints;
