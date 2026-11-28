import { describe, expect, it, vi } from "vite-plus/test";

import { underNewCell, NEW_CELL, type RailAski, railItemOf } from "./railItem";

const aski = (face: RailAski["face"]): RailAski => ({
  label: "Aski",
  face,
  onPress: vi.fn(),
  actions: [
    {
      id: "fresh",
      title: "A fresh Aski",
      subtitle: "Starts over",
      image: "arrow.counterclockwise",
    },
  ],
  onAction: vi.fn(),
});

describe("Aski's button on the rail", () => {
  it("comes just before New Cell in its group, which down a rail is right under it", () => {
    const item = railItemOf(aski({ symbol: "house" }));
    const held = underNewCell(
      [
        { type: "item", id: "files", title: "Files" },
        { type: "spacer", id: "compose-group", sizing: "fixed", width: 8 },
        { type: "item", id: NEW_CELL, title: "New Cell" },
        { type: "item", id: "after", title: "After" },
      ],
      item,
    );
    expect(held?.map((each) => each.id)).toEqual([
      "files",
      "compose-group",
      "stemcells-aski",
      NEW_CELL,
      "after",
    ]);
  });

  it("is in no header without New Cell", () => {
    expect(
      underNewCell(
        [{ type: "item", id: "files", title: "Files" }],
        railItemOf(aski({ symbol: "house" })),
      ),
    ).toBeNull();
  });

  it("is a press and a held menu, with Aski's face tinted as the bar's own glyphs and a Cell's in its colours", () => {
    const image = { uri: "data:image/png;base64,AAAA", width: 28, height: 28, scale: 3 };
    const said = aski({ image, tinted: true });
    const item = railItemOf(said);
    if (item.type !== "item" || !("icon" in item)) throw new Error("not a button");
    expect(item.icon).toEqual({ type: "templateSource", templateSource: image });
    expect(item.visibilityPriority).toBe("high");
    item.onPress?.();
    expect(said.onPress).toHaveBeenCalledOnce();
    const action = item.menu?.children[0];
    if (action?.type !== "menuItem") throw new Error("not an action");
    expect(action.title).toBe("A fresh Aski");
    action.onPress?.();
    expect(said.onAction).toHaveBeenCalledWith("fresh");
    const cell = railItemOf(aski({ image, tinted: false }));
    expect("icon" in cell ? cell.icon : null).toEqual({ type: "imageSource", imageSource: image });
  });
});
