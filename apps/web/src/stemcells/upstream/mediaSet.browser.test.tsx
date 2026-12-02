// Contract: a sent message's pictures and videos are one set of equal squares filling its row
// (`media/mediaSet.ts`, `set.css`), by the phone's rule (`stillBox.ts`, `mediaSet`). The set
// measures upstream's row, its `@container`, and a message reaches 80% of it; upstream's tile
// classes (4:3, collage spans, a video's `object-contain`) give way to the set's.
import { describe, expect, it } from "vite-plus/test";

import userMessageRow from "../../components/chat/TimelineUserMessageRow.tsx?raw";
import { mediaSetRoot } from "../media/mediaSet";
import { mediaSet, STILL_BOX } from "../media/stillBox";
import { render } from "./testRender";

function Message(props: {
  readonly row: number;
  readonly pictures: number;
  readonly videos: number;
}) {
  const pictures = Array.from({ length: props.pictures }, (_, index) => `picture-${index}`);
  const videos = Array.from({ length: props.videos }, (_, index) => `video-${index}`);
  return (
    <div className="@container" style={{ width: props.row }}>
      <div
        {...mediaSetRoot(
          true,
          pictures.map(() => ({})),
          videos.length,
        )}
        className="grid w-80 grid-cols-2 gap-px rounded-2xl"
      >
        {pictures.map((id) => (
          <div key={id} className="aspect-[4/3] row-span-2" data-tile="">
            <img alt="" className="size-full object-contain" />
          </div>
        ))}
        {videos.map((id) => (
          <div key={id} data-tile="">
            <span className="block aspect-[4/3] w-full">
              <video className="aspect-video size-full object-contain" />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

describe("a sent message's pictures and videos", () => {
  it("are measured from upstream's row, which a message reaches 80% of", () => {
    expect(userMessageRow).toContain('className="group @container flex flex-col items-end gap-1"');
    expect(userMessageRow).toContain('<div className="flex max-w-[80%] justify-end">');
  });

  it.each([
    [560, 1, 3],
    [380, 5, 0],
    [900, 2, 2],
  ])(
    "fill a %i px row as the phone does: %i pictures, %i videos",
    async (row, pictures, videos) => {
      await using screen = await render(<Message row={row} pictures={pictures} videos={videos} />);
      const count = pictures + videos;
      const { columns, cell } = mediaSet(row * 0.8, count);
      const tiles = [...screen.container.querySelectorAll("[data-tile]")].map((tile) =>
        tile.getBoundingClientRect(),
      );
      expect(tiles).toHaveLength(count);
      for (const tile of tiles) {
        expect(tile.width).toBeCloseTo(cell, 0);
        expect(tile.height).toBeCloseTo(cell, 0);
      }
      expect(tiles.filter((tile) => tile.top === tiles[0]!.top)).toHaveLength(columns);
      const set = screen.container.querySelector("[data-stemcells-media-set]")!;
      expect(set.getBoundingClientRect().width).toBeCloseTo(
        columns * cell + (columns - 1) * STILL_BOX.set.gap,
        0,
      );
      for (const media of screen.container.querySelectorAll("img, video")) {
        expect(getComputedStyle(media).objectFit).toBe("cover");
      }
    },
  );

  it("leaves a lone picture upstream's own shape", () => {
    expect(mediaSetRoot(true, [{}], 0)).toEqual({});
    expect(mediaSetRoot(false, [{}, {}], 1)).toEqual({});
    expect(mediaSetRoot(true, [{}, { source: { kind: "snap-shot" } }], 0)).toEqual({});
  });
});
