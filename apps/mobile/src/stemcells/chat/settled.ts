// Where a view stands in the window once UIKit has placed it. The bar lays its title out after
// React and may slide it in, and a pushed chat slides in too, so a reading counts once two frames
// agree; one that never settles gives its last reading, or null.

import type { ViewInstance } from "react-native";

const FRAMES = 60;

export interface Placed {
  readonly x: number;
  readonly width: number;
}

/**
 * Measures `view` each frame until it stands still; returns a cancel for an unmount. `placed`
 * tells a reading from one taken before the view had its place: the bar's title reads 0 until
 * UIKit puts it after the bar's leading margin.
 */
export function measureSettled(
  view: () => ViewInstance | null,
  done: (at: Placed | null) => void,
  placed: (at: Placed) => boolean = (at) => at.x > 0,
) {
  let frame = 0;
  let last: Placed | null = null;
  let cancelled = false;
  let request = requestAnimationFrame(function read() {
    view()?.measureInWindow((x, _y, width) => {
      if (cancelled) return;
      const at = { x, width };
      const settled = placed(at) && last !== null && last.x === x && last.width === width;
      if (placed(at)) last = at;
      if (settled || ++frame >= FRAMES) done(last);
      else request = requestAnimationFrame(read);
    });
  });
  return () => {
    cancelled = true;
    cancelAnimationFrame(request);
  };
}
