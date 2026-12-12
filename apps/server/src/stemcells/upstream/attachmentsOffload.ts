// oxlint-disable effecttsgo/node-builtin-import -- Matches upstream attachmentStore's synchronous resolution contract.
import * as NodeFS from "node:fs";

import { resolveAttachmentRelativePath } from "../../attachmentPaths.ts";
import { readMountedOffloadDir } from "../disk/attachmentsOffload.ts";

// Seam for `apps/server/src/attachmentStore.ts`: when a finalized attachment isn't in local
// `attachmentsDir`, look in the mounted external offload folder so views, downloads, providers
// and thread cleanup keep working transparently while new uploads stay on the startup drive.

export function resolveOffloadedRelativePath(
  attachmentsDir: string,
  relativePath: string,
): string | null {
  const offloadDir = readMountedOffloadDir(attachmentsDir);
  if (offloadDir === null) return null;
  const candidate = resolveAttachmentRelativePath({
    attachmentsDir: offloadDir,
    relativePath,
  });
  return candidate && NodeFS.existsSync(candidate) ? candidate : null;
}

export function resolveOffloadedPathById(
  attachmentsDir: string,
  normalizedId: string,
  fileExtension: string | null,
  imageExtensions: ReadonlyArray<string>,
): string | null {
  const offloadDir = readMountedOffloadDir(attachmentsDir);
  if (offloadDir === null) return null;
  if (fileExtension !== null) {
    const candidate = resolveAttachmentRelativePath({
      attachmentsDir: offloadDir,
      relativePath: `${normalizedId}.${fileExtension.toLowerCase()}`,
    });
    return candidate && NodeFS.existsSync(candidate) ? candidate : null;
  }
  for (const extension of imageExtensions) {
    const candidate = resolveAttachmentRelativePath({
      attachmentsDir: offloadDir,
      relativePath: `${normalizedId}${extension}`,
    });
    if (candidate && NodeFS.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}
