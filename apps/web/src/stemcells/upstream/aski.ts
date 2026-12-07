/**
 * Aski's chat on the primary server: read from the server's Needs stream (`askiThreadId`), or
 * created via `POST /api/stemcells/aski/ensure` on any real provider (no duplicate `"aski"`
 * provider instance in settings.json).
 */
import { useAtomValue } from "@effect/atom-react";
import { useEffect, useState } from "react";

import { ASKI_ENSURE_PATH } from "../../../../../stemcells/aski/show.ts";
import { environmentCatalog } from "../../connection/catalog";
import { useProjects, useQuietThreadShell, useThreadShells } from "../../state/entities";
import { usePrimaryEnvironmentId } from "../../state/environments";
import { primaryServerConfigAtom } from "../../state/server";
import { useEnvironmentShellStatus } from "../../state/shell";
import { isThreadRouteSnapshotAuthoritative } from "../../threadRoutes";
import {
  askiChatAmong,
  rememberAskiThread,
  rememberPastAskiThreads,
  rememberedAskiThread,
} from "../aski/setup";
import { useNeeds } from "../needs/stream";
import type { CellRef } from "../tabs/layout";
import { chatFactsOf } from "./askiChats";
import { requestPrimary } from "./askiSide";
import { useCellPresence } from "./chat";
import { threadRefOf } from "./routes";

export type AskiChat =
  | { readonly status: "starting" }
  | { readonly status: "ready"; readonly cell: CellRef }
  | {
      readonly status: "unavailable";
      readonly reason: "no-server" | "no-provider" | "no-project" | "failed";
    };

let stepInFlight: string | null = null;
const ensuredFor = new Set<string>();

async function runStep(step: string, work: () => Promise<void>, fail: () => void): Promise<void> {
  stepInFlight = step;
  try {
    await work();
  } catch {
    fail();
  } finally {
    stepInFlight = null;
  }
}

/** `setsUp`: whether this page may ask the server to ensure Aski when there is none yet. */
export function useAskiChat(setsUp = true): AskiChat {
  const catalogReady = useAtomValue(environmentCatalog.catalogValueAtom).isReady;
  const environmentId = usePrimaryEnvironmentId();
  const config = useAtomValue(primaryServerConfigAtom);
  const needs = useNeeds();
  const hasProject = useProjects().some((project) => project.environmentId === environmentId);
  const [remembered, setRemembered] = useState<{ environmentId: string; threadId: string } | null>(
    null,
  );
  const [failed, setFailed] = useState(false);

  const serverAskiId = needs.askiThreadId ?? null;
  const serverPastIds = needs.askiPastThreadIds;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Keep localStorage aligned with the server's active and retired Aski thread ids.
  useEffect(() => {
    if (serverPastIds !== undefined && serverPastIds.length > 0) {
      rememberPastAskiThreads(serverPastIds);
    }
    if (environmentId !== null && serverAskiId !== null) {
      rememberAskiThread(environmentId, serverAskiId);
    }
  }, [environmentId, serverAskiId, serverPastIds]);

  const threadId =
    environmentId === null
      ? null
      : (serverAskiId ??
        (remembered?.environmentId === environmentId
          ? remembered.threadId
          : rememberedAskiThread(environmentId)));
  const cell: CellRef | null =
    environmentId !== null && threadId !== null ? { environmentId, threadId, draftId: null } : null;
  const presence = useCellPresence(cell);
  const scratch = config?.scratchWorkspaceRoot != null;
  const chatsLoaded = isThreadRouteSnapshotAuthoritative(useEnvironmentShellStatus(environmentId));

  const shell = useQuietThreadShell(
    presence.liveness === "alive" && cell ? threadRefOf(cell) : null,
  );
  const putAway = shell?.settledOverride === "settled" && shell.pinnedAt === null;
  const needsThread = cell === null || presence.liveness === "gone" || putAway;

  // Fallback for an older server before `askiThreadId`: adopt a legacy `"aski"` thread if present.
  const serverChats = useThreadShells(needsThread && chatsLoaded && serverAskiId === null);
  const adoptedChat =
    environmentId !== null && needsThread && chatsLoaded && serverAskiId === null
      ? askiChatAmong(chatFactsOf(serverChats, environmentId))
      : null;
  const adopted = adoptedChat?.threadId ?? null;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Remember an adopted legacy Aski thread for fast reload before the server snapshot arrives.
  useEffect(() => {
    if (environmentId === null || adopted === null) return;
    rememberAskiThread(environmentId, adopted);
  }, [environmentId, adopted]);

  const hasUsableProvider =
    config === null ||
    config.providers.length === 0 ||
    config.providers.some((provider) => provider.installed && provider.enabled);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Ask the server to create Aski's chat once when none exists or the active one was settled.
  useEffect(() => {
    if (!setsUp || environmentId === null || failed || stepInFlight !== null) return;
    if (!needsThread || !chatsLoaded || adopted !== null) return;
    if (serverAskiId !== null && !putAway && presence.liveness !== "gone") return;
    if (!hasUsableProvider || (!hasProject && !scratch)) return;
    const ensureKey = `${environmentId}:${serverAskiId ?? "none"}`;
    if (ensuredFor.has(ensureKey)) return;
    ensuredFor.add(ensureKey);
    void runStep(
      "ensure",
      async () => {
        const response = await requestPrimary("POST", ASKI_ENSURE_PATH);
        if (!response.ok) {
          setFailed(true);
          return;
        }
        const body = (await response.json()) as { threadId?: unknown };
        if (typeof body.threadId !== "string") {
          setFailed(true);
          return;
        }
        rememberAskiThread(environmentId, body.threadId);
        setRemembered({ environmentId, threadId: body.threadId });
      },
      () => setFailed(true),
    );
  }, [
    setsUp,
    environmentId,
    failed,
    needsThread,
    chatsLoaded,
    serverAskiId,
    putAway,
    presence.liveness,
    adopted,
    hasUsableProvider,
    hasProject,
    scratch,
  ]);

  if (environmentId === null) {
    return catalogReady ? { status: "unavailable", reason: "no-server" } : { status: "starting" };
  }
  if (!hasUsableProvider) return { status: "unavailable", reason: "no-provider" };
  if (failed) return { status: "unavailable", reason: "failed" };
  if (serverAskiId !== null && !putAway && presence.liveness !== "gone") {
    return { status: "ready", cell: { environmentId, threadId: serverAskiId, draftId: null } };
  }
  if (adopted !== null) {
    return { status: "ready", cell: { environmentId, threadId: adopted, draftId: null } };
  }
  if (cell !== null && presence.liveness === "alive" && !putAway) {
    return { status: "ready", cell };
  }
  if (config !== null && !hasProject && !scratch && needsThread) {
    return { status: "unavailable", reason: "no-project" };
  }
  return { status: "starting" };
}
