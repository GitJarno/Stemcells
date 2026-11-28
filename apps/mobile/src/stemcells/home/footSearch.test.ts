import { describe, expect, it } from "vite-plus/test";

import { footBar, searchStands } from "./footSearch";

describe("the home's one-bar foot", () => {
  it("gives its place to the search while the field is held, and after while it holds words", () => {
    expect(footBar(true, { searchMode: "active", query: "" })).toBe("searching");
    expect(footBar(true, { searchMode: "expanded", query: "deploy" })).toBe("searching");
  });

  it("comes back once an empty field is let go, without a cancel", () => {
    expect(footBar(true, { searchMode: "expanded", query: " " })).toBe("resting");
    expect(footBar(true, { searchMode: "resting", query: "" })).toBe("resting");
  });

  it("is no bar where T3's search stands elsewhere", () => {
    expect(footBar(false, { searchMode: "resting", query: "" })).toBe("none");
  });

  it("leaves T3's field standing at rest on every other list", () => {
    const resting = { searchMode: "resting", query: "" } as const;
    expect(searchStands(true, "threads", resting)).toBe(false);
    expect(searchStands(true, "settings", resting)).toBe(true);
    expect(searchStands(false, "threads", resting)).toBe(true);
  });
});
