// The photos picked on Add to Chat, in the order they were tapped: the order
// they reach the composer, as the original app's card and the Mac's composer stage
// files. A tap picks a photo or lets it go; once a go is full, a tap on
// another is refused, and the card says why.

/** Photos a go takes, half T3's attachment cap (100), so a day's shots go in one or two. */
export const GO = 50;

/**
 * Picks read from the library at once: a smaller one is drawn again at full size first, and ten
 * at a time keeps that within the phone's memory.
 */
export const READ_AT_ONCE = 10;

export type Toggled = "picked" | "unpicked" | "full";

/** `picks` after a tap on `id`, and what the tap did. */
export function toggle(
  picks: readonly string[],
  id: string,
  limit: number = GO,
): { readonly picks: readonly string[]; readonly toggled: Toggled } {
  if (picks.includes(id)) {
    return { picks: picks.filter((picked) => picked !== id), toggled: "unpicked" };
  }
  if (picks.length >= limit) return { picks, toggled: "full" };
  return { picks: [...picks, id], toggled: "picked" };
}

/** Where `id` stands among `picks`, from 1; undefined when it isn't picked. */
export function numberOf(picks: readonly string[], id: string): number | undefined {
  const index = picks.indexOf(id);
  return index < 0 ? undefined : index + 1;
}
