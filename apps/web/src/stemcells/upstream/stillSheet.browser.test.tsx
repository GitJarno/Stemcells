// Contract: the pictures a Cell viewed together (upstream's `ViewedImagesTimelineRow`, our
// substitute) are a sheet of equal square tiles filling the row at any width, by the rule the phone
// lays them out with (`stillBox.ts`). Upstream packs 160 px tiles from the left.
import { describe, expect, it } from "vite-plus/test";

import {
  TimelineRowCtx,
  type TimelineRowSharedState,
} from "../../components/chat/timelineRowContext";
import { STILL_BOX } from "../media/stillBox";
import { ViewedImagesTimelineRow } from "./substitutes/TimelineWorkEntryRow";
import { render } from "./testRender";

const CHAT = { threadRef: { environmentId: "env", threadId: "thread-o" }, workspaceRoot: "/repo" };

function Viewed(props: { readonly width: number; readonly count: number }) {
  const images = Array.from({ length: props.count }, (_, index) => ({
    path: `/repo/shot-${index}.png`,
    pending: true,
  }));
  return (
    <div data-testid="column" style={{ width: props.width }}>
      <TimelineRowCtx value={CHAT as unknown as TimelineRowSharedState}>
        <ViewedImagesTimelineRow
          row={{ kind: "viewed-images", id: "viewed", createdAt: "", images } as never}
        />
      </TimelineRowCtx>
    </div>
  );
}

const { gap, minCell } = STILL_BOX.sheet;

describe("pictures a Cell viewed together", () => {
  it.each([
    [300, 2],
    [370, 3],
    [640, 5],
    [720, 6],
  ])("fill a %i px row with %i equal square tiles a row", async (width, columns) => {
    await using screen = await render(<Viewed width={width} count={7} />);
    const gallery = screen.container.querySelector<HTMLElement>("[data-image-gallery]")!;
    const tiles = [...screen.container.querySelectorAll("[data-still-box=tile]")].map((tile) =>
      tile.getBoundingClientRect(),
    );
    const row = gallery.getBoundingClientRect();
    const style = getComputedStyle(gallery);
    const [left, right] = [parseFloat(style.paddingLeft), parseFloat(style.paddingRight)];
    const inner = row.width - left - right;
    const cell = (inner - gap * (columns - 1)) / columns;

    expect(tiles).toHaveLength(7);
    expect(cell).toBeGreaterThanOrEqual(Math.min(minCell, inner / 2 - gap / 2));
    expect(cell).toBeLessThanOrEqual(STILL_BOX.tile.size);
    for (const tile of tiles) {
      expect(tile.width).toBeCloseTo(cell, 1);
      expect(tile.height).toBeCloseTo(cell, 1);
    }
    const firstRow = tiles.filter((tile) => tile.top === tiles[0]!.top);
    expect(firstRow).toHaveLength(columns);
    expect(firstRow[0]!.left).toBeCloseTo(row.left + left, 1);
    expect(firstRow.at(-1)!.right).toBeCloseTo(row.right - right, 1);
    expect(tiles[columns]!.top - tiles[0]!.bottom).toBeCloseTo(gap, 1);
  });

  it("keeps a lone picture a tile of its row, not the row's width", async () => {
    await using screen = await render(<Viewed width={720} count={1} />);
    const tile = screen.container.querySelector("[data-still-box=tile]")!.getBoundingClientRect();
    expect(tile.width).toBeCloseTo(tile.height, 1);
    expect(tile.width).toBeLessThan(STILL_BOX.tile.size);
  });
});
