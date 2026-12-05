import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import { EnvironmentId, ProjectId } from "@t3tools/contracts";
import { beforeEach, expect, it, vi } from "vite-plus/test";

import { DraftId, useComposerDraftStore } from "../../../composerDraftStore";
import { fileDraftUnderPane } from "../drafts";
import { moveDraftToProject } from "./moveDraftToProject";

vi.mock("../../../lib/retargetDraftWorkspace", () => ({
  retargetDraftWorkspace: () => Promise.resolve({}),
}));

const environmentId = EnvironmentId.make("environment-local");
const draftId = DraftId.make("draft-1");

function makeProject(name: string): EnvironmentProject {
  return {
    id: ProjectId.make(name),
    environmentId,
    title: name,
    workspaceRoot: `/work/${name}`,
    repositoryIdentity: null,
    defaultModelSelection: null,
    createdAt: "2026-03-01T00:00:00.000Z",
    updatedAt: "2026-03-01T00:00:00.000Z",
    scripts: [],
  };
}

beforeEach(() => {
  useComposerDraftStore.setState({
    draftsByThreadKey: {},
    draftThreadsByThreadKey: {},
    logicalProjectDraftThreadKeyByLogicalProjectKey: {},
  });
  useComposerDraftStore
    .getState()
    .setProjectDraftThreadId(scopeProjectRef(environmentId, ProjectId.make("first")), draftId);
});

// Upstream's leaves an empty draft and opens the project's own, which a pane's route lands in
// another tab: a casual chat from a new Cell left the Cell on its old project.
it("moves a pane's empty draft to the project where it is, still filed under its pane", () => {
  fileDraftUnderPane(draftId, "pane-1");

  expect(moveDraftToProject(draftId, makeProject("scratch"))).toBe(true);

  const session = useComposerDraftStore.getState().getDraftSession(draftId);
  expect(session?.projectId).toBe("scratch");
  expect(session?.logicalProjectKey).toBe("stemcells:pane:pane-1");
});
