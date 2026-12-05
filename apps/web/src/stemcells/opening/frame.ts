/**
 * The opening's first frame on the Mac, in the page itself: the boot shell's ground with "stem"
 * at the middle, painted with the page's first paint (a desktop window shows on that paint), and
 * its driver inline after it. The build puts it into upstream's `index.html`, outside `#root`, so
 * the app's first render leaves it standing over the half-made screen.
 */
import { WORDMARK_VIEW_BOX } from "../../../../../stemcells/brand/mark.ts";
import {
  BLOOM_FEATHER,
  BLOOM_WIDE,
  BLOOM_SEAM,
  BLOOM_THIN,
  BLOOM_WORD_GONE,
  OPENING_BOX,
  OPENING_EDGE,
  OPENING_HEIGHT,
  OPENING_MOTION,
  OPENING_TUCK,
  WORD_GROUND,
  WORDMARK_CELLS,
  WORDMARK_STEM,
} from "../../../../../stemcells/brand/opening.ts";
import { type OpeningConfig, runOpening } from "./driver.ts";

const SCALE = OPENING_HEIGHT / OPENING_BOX.height;
const px = (value: number) => `${Number(value.toFixed(2))}px`;
const WIDTH = OPENING_BOX.width * SCALE;
const EDGE = (OPENING_EDGE - OPENING_BOX.x) * SCALE;
const TUCK = OPENING_TUCK * SCALE;
const curve = (points: readonly number[]) => `cubic-bezier(${points.join(", ")})`;

const CONFIG: OpeningConfig = {
  height: OPENING_HEIGHT,
  tuck: TUCK,
  reveal: OPENING_MOTION.reveal,
  revealCurve: curve(OPENING_MOTION.revealCurve),
  cap: OPENING_MOTION.cap,
  bloom: OPENING_MOTION.bloom,
  bloomCurve: curve(OPENING_MOTION.bloomCurve),
  feather: BLOOM_FEATHER,
  wide: BLOOM_WIDE,
  wordGone: BLOOM_WORD_GONE,
  seam: BLOOM_SEAM,
  thinFrom: BLOOM_THIN.from,
  thinTo: BLOOM_THIN.to,
  ownLands: WORD_GROUND.lands,
  ownFades: WORD_GROUND.fades,
  fade: OPENING_MOTION.fade,
  fadeCurve: curve(OPENING_MOTION.fadeCurve),
};

const half = (path: string, left: number) =>
  `<svg viewBox="${WORDMARK_VIEW_BOX}" width="${px(WIDTH)}" height="${px(OPENING_HEIGHT)}" style="left:${px(left)}"><path fill="currentColor" d="${path}"/></svg>`;

// The ground and ink are the boot shell's, per theme, so nothing changes where they meet. The
// bloom's disc and sheets wear the same ground (`driver.ts` opens them), and so does the word's own.
const STYLE = `<style>
#stemcells-opening{--opening-ground:#ffffff;position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;color:#262626;-webkit-app-region:drag;-webkit-user-select:none;user-select:none}
html.dark #stemcells-opening{--opening-ground:#000000;color:#f5f5f5}
html[data-theme-selected="true"] #stemcells-opening{--opening-ground:var(--boot-background);color:var(--boot-foreground)}
#stemcells-opening [data-ground],#stemcells-opening [data-bloom]{position:absolute;inset:0;background:var(--opening-ground)}
#stemcells-opening [data-bloom]{background:none}
#stemcells-opening [data-bloom]>*{position:absolute;left:0;top:0;width:100vw;height:100vh;background-color:var(--opening-ground);will-change:transform}
#stemcells-opening [data-bloom]>:first-child{background-color:transparent}
#stemcells-opening [hidden]{display:none}
#stemcells-opening [data-word]{position:relative;flex:none;width:${px(WIDTH)};height:${px(OPENING_HEIGHT)};transform:translateX(${px(TUCK / 2)})}
#stemcells-opening svg{position:absolute;top:0;display:block}
#stemcells-opening [data-own]{position:absolute;inset:${px(-WORD_GROUND.pad)};border-radius:${px(OPENING_HEIGHT / 2 + WORD_GROUND.pad)};background:var(--opening-ground);box-shadow:0 0 ${px(WORD_GROUND.feather)} var(--opening-ground)}
#stemcells-opening [data-ink]{position:absolute;inset:0}
#stemcells-opening [data-under]{position:absolute;top:0;bottom:0;left:${px(EDGE)};width:${px(WIDTH - EDGE)};overflow:hidden}
#stemcells-opening [data-cells]{position:absolute;inset:0;transform:translateX(${px(-TUCK)})}
#boot-shell-logo{visibility:hidden}
html[data-opening] [data-opening-landing]{opacity:0}
</style>`;

const MARKUP =
  `<div id="stemcells-opening" aria-hidden="true"><div data-ground></div>` +
  `<div data-bloom hidden><div></div><div></div><div></div><div></div><div></div></div><div data-word><div data-own></div><div data-ink>` +
  half(WORDMARK_STEM, 0) +
  `<div data-under><div data-cells>${half(WORDMARK_CELLS, -EDGE)}</div></div></div></div></div>`;

// Classic, so it runs as the page finishes parsing, before upstream's deferred app bundle.
const DRIVER = `<script>(${runOpening.toString()})(${JSON.stringify(CONFIG)});</script>`;

/**
 * Upstream's `index.html` with the opening in it: its style last in the head, its frame first in
 * the body and its driver last, once `#root` and the boot shell exist.
 */
export function withOpening(html: string): string {
  const head = html.indexOf("</head>");
  const body = /<body[^>]*>/.exec(html);
  const end = html.lastIndexOf("</body>");
  if (head === -1 || body === null || end === -1) {
    throw new Error(
      "index.html lost its </head>, <body> or </body>: the opening has nowhere to go (apps/web/src/stemcells/opening/frame.ts)",
    );
  }
  const open = body.index + body[0].length;
  return (
    html.slice(0, head) +
    STYLE +
    html.slice(head, open) +
    MARKUP +
    html.slice(open, end) +
    DRIVER +
    html.slice(end)
  );
}
