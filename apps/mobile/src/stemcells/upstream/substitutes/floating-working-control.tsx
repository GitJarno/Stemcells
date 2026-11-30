// Replaces `features/threads/floating-working-control.tsx` (`substitutes.cjs`): the controls that
// float over a chat's composer stand in one dock at its top right (`dock/Dock.tsx`), with Aski's
// button where it floats, instead of centred over the reading line.
import { Dock } from "../../dock/Dock";
import { dockGeometry } from "../../dock/geometry";
import { COMPOSER } from "../composerMeasure";
import type * as Upstream from "../../../features/threads/floating-working-control";

export * from "../../../features/threads/floating-working-control";

export function FloatingWorkingControl(
  props: Parameters<typeof Upstream.FloatingWorkingControl>[0],
): ReturnType<typeof Upstream.FloatingWorkingControl> {
  return <Dock {...props} />;
}

/**
 * How far over the composer's column the dock reaches, with its touch padding and a gap: room
 * the chat keeps clear for it. One number, so the larger of the composer's two sizes.
 */
export const FLOATING_WORKING_CONTROL_COVERAGE: typeof Upstream.FLOATING_WORKING_CONTROL_COVERAGE =
  Math.max(
    ...[COMPOSER.regular, COMPOSER.large].map((size) => {
      const geometry = dockGeometry(size);
      return geometry.slop - geometry.top + geometry.gap;
    }),
  );
