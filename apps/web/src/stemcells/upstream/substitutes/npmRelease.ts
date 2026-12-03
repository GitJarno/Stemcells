// Replaces `state/npmRelease.ts` (`plugin.ts`): npm is never asked about T3's release. Upstream asks
// the server for it before a track switch and before Update Everything moves the servers;
// Stemcells updates from its own source and offers no T3 build (`updates.tsx`).
import { ServerNpmReleaseError } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import { Atom } from "effect/reactivity";

import type * as Upstream from "../../../state/npmRelease";

export { npmReleaseFailureMessage } from "../../../state/npmRelease";

const NOT_ASKED = new ServerNpmReleaseError({
  reason: "Stemcells updates from its own source, so it never asks npm for a release.",
});

export const npmReleaseAtom: typeof Upstream.npmReleaseAtom = Atom.family((spec: string) =>
  Atom.make(Effect.fail(NOT_ASKED)).pipe(Atom.withLabel(`npm-release:${spec}`)),
);
