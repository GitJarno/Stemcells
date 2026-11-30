import { requireOptionalNativeModule } from "expo";

/**
 * The public key this phone's pushes are sealed to (`modules/stemcells-edge/ios/PushSeal.swift`),
 * made the first time; null off iOS, in a build from before sealing, or when the Keychain
 * refuses. A Mac seals nothing to a phone without one: it sends that phone a cover alone.
 */
export function pushSealKey(): string | null {
  try {
    const edge = requireOptionalNativeModule<{ readonly pushSealKey?: () => string | null }>(
      "StemcellsEdge",
    );
    return edge?.pushSealKey?.() ?? null;
  } catch {
    return null;
  }
}
