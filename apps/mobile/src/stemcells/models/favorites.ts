// The phone pick's Favorites line and star, from T3's sheet session: the keys it stars models by,
// which are each option's own `key`, and the models the pick's lines offer.
import { conciseModelName, type FavoriteEntry, favoritesLine, type LineupModel } from "./kit";

type Offered = LineupModel & { readonly option: { readonly key: string } };

export interface PickFavorites<M> {
  /** Empty, and so not drawn, until the session's favorites load. */
  readonly line: readonly FavoriteEntry<M>[];
  /** What the Model section's star stars: the lit model; null with none lit or before loading. */
  readonly star: { readonly model: M; readonly name: string; readonly starred: boolean } | null;
}

export function pickFavorites<M extends Offered>(input: {
  readonly lines: readonly { readonly agent: string; readonly models: readonly M[] }[];
  readonly favoriteKeys: ReadonlySet<string>;
  readonly loaded: boolean;
  readonly lit: M | null;
}): PickFavorites<M> {
  if (!input.loaded) return { line: [], star: null };
  const offered = input.lines.flatMap((line) =>
    line.models.map((model) => ({ key: model.option.key, agent: line.agent, model })),
  );
  return {
    line: favoritesLine(input.favoriteKeys, offered),
    star: input.lit && {
      model: input.lit,
      name: conciseModelName(input.lit.name),
      starred: input.favoriteKeys.has(input.lit.option.key),
    },
  };
}
