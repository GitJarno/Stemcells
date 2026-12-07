/**
 * The opening's driver on the Mac, run as an inline script the moment the page parses its first
 * frame (`frame.ts`), before the app's bundle loads. Nothing outside the function: the page gets
 * its source text.
 */
export type OpeningKeyframe = {
  readonly offset: number;
  readonly opacity: number;
  readonly transform: string;
};

export interface OpeningConfig {
  readonly tuck: number;
  readonly reveal: number;
  readonly revealCurve: string;
  readonly letterStagger: number;
  readonly letterSpan: number;
  readonly cap: number;
  readonly dive: number;
  readonly curtainDelay: number;
  readonly curtain: number;
  readonly riseDelay: number;
  readonly rise: number;
  readonly diveFrames: readonly OpeningKeyframe[];
  readonly riseFrames: readonly OpeningKeyframe[];
  /** The share of the disc its edge softens over (`BLOOM_SOFT`). */
  readonly soft: number;
  /** How much wider than tall the curtain starts (`BLOOM_WIDE`). */
  readonly wide: number;
  readonly seam: number;
  /** Between these shares of the curtain's progress the remaining ground thins away. */
  readonly thinFrom: number;
  readonly thinTo: number;
  readonly fade: number;
  readonly fadeCurve: string;
}

/** What the app reaches through `handle.ts` while the word stands. */
export interface OpeningHandle {
  /**
   * Holds the word until the returned release: the first screen isn't complete yet. With
   * `within`, for at most that long from the first frame.
   */
  readonly hold: (name: string, within?: number) => () => void;
  /** A wordmark the header rise can animate, until the returned cleanup. */
  readonly land: (element: Element) => () => void;
}

export function runOpening(config: OpeningConfig): void {
  const root = document.getElementById("stemcells-opening");
  const ground = root?.querySelector<HTMLElement>("[data-ground]");
  const bloom = root?.querySelector<HTMLElement>("[data-bloom]");
  const word = root?.querySelector<HTMLElement>("[data-word]");
  const app = document.getElementById("root");
  if (!root || !ground || !bloom || !word || !app) return;
  const letters = Array.from(word.querySelectorAll<HTMLElement>("[data-letter]"));
  const page = document.documentElement;
  const opening = window as Window & { __stemcellsOpening?: OpeningHandle };
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const landings = new Set<Element>();
  const firstFrame = performance.now();
  // For a lab's eyes, in the browser's own timeline: each hold, its release and each step.
  const mark = (name: string) => performance.mark(`stemcells-opening:${name}`);
  let holds = 0;
  let revealed = false;
  let capped = false;
  let standing = true;

  const end = () => {
    mark("gone");
    watch.disconnect();
    root.remove();
    delete page.dataset.opening;
    delete opening.__stemcellsOpening;
  };
  const visibleLandings = () => {
    const shown: Element[] = [];
    for (const landing of landings) {
      const box = landing.getBoundingClientRect();
      const inside =
        box.right > 0 && box.bottom > 0 && box.left < innerWidth && box.top < innerHeight;
      const visible = landing.checkVisibility?.({ visibilityProperty: true }) ?? true;
      if (box.width > 0 && box.height > 0 && inside && visible) shown.push(landing);
    }
    return shown;
  };
  // The center wordmark zooms gently toward the camera and dives down its pipe while the ground
  // parts cleanly from screen centre and the header's wordmark rises out of its own pipe in place.
  const open = () => {
    const width = innerWidth;
    const height = innerHeight;
    const x = width / 2;
    const y = height / 2;
    const reach = Math.hypot(x, y);
    const radius = Math.ceil(Math.hypot(width, height));
    const full = reach / (radius * (1 - config.soft));
    const curtainTiming = {
      delay: config.curtainDelay,
      duration: config.curtain,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      fill: "both",
    } as const;
    const [disc, ...sheets] = Array.from(bloom.children) as HTMLElement[];
    if (!disc || sheets.length !== 4) return leave(false);
    Object.assign(disc.style, {
      left: `${x - radius}px`,
      top: `${y - radius}px`,
      width: `${radius * 2}px`,
      height: `${radius * 2}px`,
      backgroundImage: `radial-gradient(closest-side, transparent ${((1 - config.soft) * 100).toFixed(2)}%, var(--opening-ground) 100%)`,
    });
    const steps = Array.from({ length: 11 }, (_, index) => {
      const progress = index / 10;
      const scaleY = full * progress;
      const scaleX = scaleY * (1 + (config.wide - 1) * (1 - progress));
      return {
        offset: progress,
        scaleX: Math.max(scaleX, 0.001),
        scaleY: Math.max(scaleY, 0.001),
        edgeX: radius * scaleX - config.seam,
        edgeY: radius * scaleY - config.seam,
      };
    });
    disc.animate(
      steps.map((at) => ({
        offset: at.offset,
        transform: `scale(${at.scaleX}, ${at.scaleY})`,
      })),
      curtainTiming,
    );
    const edges: ReadonlyArray<(at: (typeof steps)[number]) => string> = [
      (at) => `translateY(${y - at.edgeY - height}px)`,
      (at) => `translateY(${y + at.edgeY}px)`,
      (at) => `translateX(${x - at.edgeX - width}px)`,
      (at) => `translateX(${x + at.edgeX}px)`,
    ];
    sheets.forEach((sheet, index) => {
      const edge = edges[index]!;
      sheet.animate(
        steps.map((at) => ({ offset: at.offset, transform: edge(at) })),
        curtainTiming,
      );
    });
    const thinning = bloom.animate(
      [
        { opacity: 1 },
        { opacity: 1, offset: config.thinFrom },
        { opacity: 0, offset: config.thinTo },
        { opacity: 0 },
      ],
      curtainTiming,
    );
    const diving = word.animate([...config.diveFrames], {
      duration: config.dive,
      easing: "linear",
      fill: "forwards",
    });
    const wait = config.curtainDelay + config.curtain >= config.dive ? thinning : diving;
    wait.onfinish = end;
    bloom.hidden = false;
    ground.hidden = true;
    // Start the header wordmark's pipe rise with `fill: "backwards"` before dropping `data-opening`
    // so it stays hidden during `riseDelay` and rises smoothly into place with zero leftover styles.
    for (const target of visibleLandings()) {
      target.animate([...config.riseFrames], {
        delay: config.riseDelay,
        duration: config.rise,
        easing: "linear",
        fill: "backwards",
      });
    }
    delete page.dataset.opening;
  };
  const leave = (pipe: boolean) => {
    standing = false;
    mark(holds === 0 ? "complete" : "capped");
    root.style.pointerEvents = "none";
    root.style.setProperty("-webkit-app-region", "no-drag");
    if (!pipe || reduced) {
      root.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: config.fade,
        easing: config.fadeCurve,
        fill: "forwards",
      }).onfinish = end;
      return;
    }
    open();
  };
  // The word leaves the moment "cells" is out and the app has drawn its first screen: complete, or
  // the cap passed since the app mounted. A boot error or a database upgrade's progress leaves
  // it at once, for the page.
  let mounted = false;
  const settle = () => {
    if (!standing) return;
    const boot = document.getElementById("boot-shell");
    if (document.getElementById("boot-error") || boot?.querySelector("p")?.textContent) {
      return leave(false);
    }
    if (boot !== null) return;
    if (!mounted) {
      mounted = true;
      mark("mounted");
      setTimeout(() => {
        capped = true;
        settle();
      }, config.cap);
    }
    if (revealed && (holds === 0 || capped)) leave(true);
  };
  const watch = new MutationObserver(settle);
  watch.observe(app, { childList: true, subtree: true, characterData: true });

  page.dataset.opening = "";
  opening.__stemcellsOpening = {
    hold: (name, within) => {
      if (!standing) return () => {};
      let held = true;
      holds += 1;
      mark(`+${name}`);
      const release = () => {
        if (!held) return;
        held = false;
        clearTimeout(timer);
        holds -= 1;
        mark(`-${name}`);
        // After the commit that let go: a remount (React's strict mode, a changed dependency)
        // takes its hold again within it.
        queueMicrotask(settle);
      };
      const timer =
        within === undefined
          ? undefined
          : setTimeout(release, Math.max(0, firstFrame + within - performance.now()));
      return release;
    },
    land: (element) => {
      landings.add(element);
      return () => landings.delete(element);
    },
  };

  const out = () => {
    revealed = true;
    mark("revealed");
    settle();
  };
  if (reduced) {
    word.style.transform = "none";
    for (const letter of letters) {
      letter.style.opacity = "1";
      letter.style.transform = "none";
    }
    out();
  } else {
    word.style.transform = "none";
    word.animate([{ transform: `translateX(${config.tuck / 2}px)` }, { transform: "none" }], {
      duration: config.reveal,
      easing: config.revealCurve,
    }).onfinish = out;
    letters.forEach((letter, index) => {
      letter.style.opacity = "1";
      letter.style.transform = "none";
      letter.animate(
        [
          { opacity: 0, transform: "translate(-9px, 2.5px) scale(0.86)" },
          { opacity: 1, offset: 0.72, transform: "translate(-1.5px, 0.4px) scale(0.98)" },
          { opacity: 1, transform: "none" },
        ],
        {
          delay: index * config.reveal * config.letterStagger,
          duration: config.reveal * config.letterSpan,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "backwards",
        },
      );
    });
  }
}
