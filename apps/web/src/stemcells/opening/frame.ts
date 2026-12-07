/**
 * The opening's first frame on the Mac, in the page itself: the boot shell's ground with "stem"
 * at the middle, painted with the page's first paint (a desktop window shows on that paint), and
 * its driver inline after it. The build puts it into upstream's `index.html`, outside `#root`, so
 * the app's first render leaves it standing over the half-made screen.
 */
import { WORDMARK_VIEW_BOX } from "../../../../../stemcells/brand/mark.ts";
import {
  BLOOM_SEAM,
  BLOOM_SOFT,
  BLOOM_THIN,
  BLOOM_WIDE,
  OPENING_BOX,
  OPENING_HEIGHT,
  OPENING_MOTION,
  OPENING_TUCK,
  pipeDiveAt,
  pipeRiseAt,
  REVEAL_LETTER_SPAN,
  REVEAL_LETTER_STAGGER,
  WORDMARK_CELLS_LETTERS,
  WORDMARK_STEM,
} from "../../../../../stemcells/brand/opening.ts";
import { type OpeningConfig, type OpeningKeyframe, runOpening } from "./driver.ts";

const SCALE = OPENING_HEIGHT / OPENING_BOX.height;
const px = (value: number) => `${Number(value.toFixed(2))}px`;
const num = (value: number) => Number(value.toFixed(3));
const WIDTH = OPENING_BOX.width * SCALE;
const TUCK = OPENING_TUCK * SCALE;
const curve = (points: readonly number[]) => `cubic-bezier(${points.join(", ")})`;

function samplePipe(
  duration: number,
  steps: number,
  at: (ms: number) => {
    readonly scale: number;
    readonly translateY: number;
    readonly opacity: number;
  },
): readonly OpeningKeyframe[] {
  return Array.from({ length: steps + 1 }, (_, index) => {
    const offset = index / steps;
    const pose = at(offset * duration);
    return {
      offset: num(offset),
      opacity: num(pose.opacity),
      transform: `translateY(${px(pose.translateY)}) scale(${num(pose.scale)})`,
    };
  });
}

const CONFIG: OpeningConfig = {
  tuck: TUCK,
  reveal: OPENING_MOTION.reveal,
  revealCurve: curve(OPENING_MOTION.revealCurve),
  letterStagger: REVEAL_LETTER_STAGGER,
  letterSpan: REVEAL_LETTER_SPAN,
  cap: OPENING_MOTION.cap,
  dive: OPENING_MOTION.dive,
  curtainDelay: OPENING_MOTION.curtainDelay,
  curtain: OPENING_MOTION.curtain,
  riseDelay: OPENING_MOTION.riseDelay,
  rise: OPENING_MOTION.rise,
  diveFrames: samplePipe(OPENING_MOTION.dive, 20, pipeDiveAt),
  riseFrames: samplePipe(OPENING_MOTION.rise, 24, pipeRiseAt),
  soft: BLOOM_SOFT,
  wide: BLOOM_WIDE,
  seam: BLOOM_SEAM,
  thinFrom: BLOOM_THIN.from,
  thinTo: BLOOM_THIN.to,
  fade: OPENING_MOTION.fade,
  fadeCurve: curve(OPENING_MOTION.fadeCurve),
};

const glyph = (path: string) =>
  `<svg viewBox="${WORDMARK_VIEW_BOX}" width="${px(WIDTH)}" height="${px(OPENING_HEIGHT)}"><path fill="currentColor" d="${path}"/></svg>`;

const cellLetters = WORDMARK_CELLS_LETTERS.map((letter) => {
  const ox = px((letter.centerX - OPENING_BOX.x) * SCALE);
  const oy = px((letter.centerY - OPENING_BOX.y) * SCALE);
  return `<div data-letter style="transform-origin:${ox} ${oy}">${glyph(letter.path)}</div>`;
}).join("");

// The ground and ink are the boot shell's, per theme, so nothing changes where they meet.
const STYLE = `<style>
#stemcells-opening{--opening-ground:#ffffff;position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;color:#262626;-webkit-app-region:drag;-webkit-user-select:none;user-select:none}
html.dark #stemcells-opening{--opening-ground:#000000;color:#f5f5f5}
html[data-theme-selected="true"] #stemcells-opening{--opening-ground:var(--boot-background);color:var(--boot-foreground)}
#stemcells-opening [data-ground],#stemcells-opening [data-bloom]{position:absolute;inset:0;background:var(--opening-ground)}
#stemcells-opening [data-bloom]{background:none}
#stemcells-opening [data-bloom]>*{position:absolute;left:0;top:0;width:100vw;height:100vh;background-color:var(--opening-ground);will-change:transform}
#stemcells-opening [data-bloom]>:first-child{background-color:transparent}
#stemcells-opening [hidden]{display:none}
#stemcells-opening [data-word]{position:relative;flex:none;width:${px(WIDTH)};height:${px(OPENING_HEIGHT)};transform:translateX(${px(TUCK / 2)});will-change:transform,opacity}
#stemcells-opening svg{position:absolute;left:0;top:0;display:block}
#stemcells-opening [data-letter]{position:absolute;inset:0;opacity:0;transform:translate(-9px,2.5px) scale(0.86);will-change:transform,opacity}
#boot-shell-logo{visibility:hidden}
html[data-opening] [data-opening-landing]{opacity:0}
</style>`;

const MARKUP =
  `<div id="stemcells-opening" aria-hidden="true"><div data-ground></div>` +
  `<div data-bloom hidden><div></div><div></div><div></div><div></div><div></div></div><div data-word>` +
  glyph(WORDMARK_STEM) +
  cellLetters +
  `</div></div>`;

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
