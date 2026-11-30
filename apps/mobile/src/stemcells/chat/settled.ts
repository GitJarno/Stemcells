// Where a view the native bar hosts stands in the window once UIKit has placed it. The bar lays
// its title out after React and may slide it in, so a reading counts once two frames agree; one
// that never settles gives its last reading, or null.

import type { ViewInstance } from "react-native";

const FRAMES = 60;

/** Measures `view` each frame until it stands still; returns a cancel for an unmount. */
export function measureSettled(
  view: () => ViewInstance | null,
  done: (left: number | null) => void,
) {
  let frame = 0;
  let last: number | null = null;
  let cancelled = false;
  let request = requestAnimationFrame(function read() {
    view()?.measureInWindow((x) => {
      if (cancelled) return;
      const settled = x > 0 && x === last;
      if (x > 0) last = x;
      if (settled || ++frame >= FRAMES) done(last);
      else request = requestAnimationFrame(read);
    });
  });
  return () => {
    cancelled = true;
    cancelAnimationFrame(request);
  };
}
