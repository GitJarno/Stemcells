import { describe, expect, it } from "vite-plus/test";

import { pickFavorites } from "./favorites";

// Models as the pick's lines offer them: each option keyed as T3's session stars it.
const model = (agent: string, slug: string, name: string) => ({
  slug,
  name,
  option: { key: `${agent}:${slug}` },
});
const opus = model("claudeAgent", "claude-opus-5-5", "Opus 5.5");
const opusOlder = model("claudeAgent", "claude-opus-4-8", "Opus 4.8");
const sol = model("codex", "gpt-6.1-sol", "Sol 6.1");
const lines = [
  { agent: "Claude", models: [opus, opusOlder] },
  { agent: "Codex", models: [sol] },
];

describe("the phone pick's favorites", () => {
  it("draws no line before the favorites load, or with none starred", () => {
    const keys = new Set([sol.option.key]);
    expect(pickFavorites({ lines, favoriteKeys: keys, loaded: false, lit: opus })).toEqual({
      line: [],
      star: null,
    });
    expect(pickFavorites({ lines, favoriteKeys: new Set(), loaded: true, lit: opus }).line).toEqual(
      [],
    );
  });

  it("stars the lit model, and says whether it is starred", () => {
    const unstarred = pickFavorites({ lines, favoriteKeys: new Set(), loaded: true, lit: opus });
    expect(unstarred.star).toEqual({ model: opus, name: "Opus 5.5", starred: false });
    const starred = pickFavorites({
      lines,
      favoriteKeys: new Set([opus.option.key]),
      loaded: true,
      lit: opus,
    });
    expect(starred.star?.starred).toBe(true);
  });

  it("lines the starred models up as starred, each on its own agent, offered ones alone", () => {
    const { line } = pickFavorites({
      lines,
      favoriteKeys: new Set([sol.option.key, "claudeAgent:claude-opus-3", opusOlder.option.key]),
      loaded: true,
      lit: opus,
    });
    expect(line.map((chip) => [chip.label, chip.model])).toEqual([
      ["Sol 6.1 · Codex", sol],
      ["Opus 4.8 · Claude", opusOlder],
    ]);
  });
});
