// Replaces `lib/moveDraftToProject.ts` (`plugin.ts`): a draft a Cell's pane holds changes project
// where it is, written in or not. Upstream's leaves an empty draft and opens the project's own,
// which here lands in another tab and leaves the pane on the old project (`drafts.ts`).
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";

import type { DraftId } from "../../../composerDraftStore";
import { moveDraftToProject as moveUpstream } from "../../../lib/moveDraftToProject";
import { heldByPane } from "../drafts";
import { moveDraft } from "../draftWords";

export * from "../../../lib/moveDraftToProject";

export function moveDraftToProject(draftId: DraftId, project: EnvironmentProject): boolean {
  if (!heldByPane(draftId)) return moveUpstream(draftId, project);
  moveDraft(draftId, `${project.environmentId}:${project.id}`);
  return true;
}
