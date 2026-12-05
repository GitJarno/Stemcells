/**
 * The opening's driver on the Mac, run as an inline script the moment the page parses its first
 * frame (`frame.ts`), before the app's bundle loads. Nothing outside the function: the page gets
 * its source text.
 */
export interface OpeningConfig {
  /** The word's height, its tuck and the motion, in CSS pixels and milliseconds. */
  readonly height: number;
  readonly tuck: number;
  readonly reveal: number;
  readonly revealCurve: string;
  readonly cap: number;
  readonly bloom: number;
  readonly bloomCurve: string;
  /** The share of the disc its edge softens over (`BLOOM_SOFT`). */
  readonly soft: number;
  /** How much wider than tall the bloom starts (`BLOOM_WIDE`). */
  readonly wide: number;
  /** With no wordmark to land on, the word has faded by this share of the bloom. */
  readonly wordGone: number;
  readonly seam: number;
  /** Between these shares of the bloom the ground the disc hasn't opened thins away. */
  readonly thinFrom: number;
  readonly thinTo: number;
  /** From these shares of the bloom the word's own ground goes, as it lands or where it fades. */
  readonly ownLands: number;
  readonly ownFades: number;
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
  /** A wordmark the word can land on, until the returned cleanup. */
  readonly land: (element: Element) => () => void;
}

export function runOpening(config: OpeningConfig): void {
  const root = document.getElementById("stemcells-opening");
  const ground = root?.querySelector<HTMLElement>("[data-ground]");
  const bloom = root?.querySelector<HTMLElement>("[data-bloom]");
  const word = root?.querySelector<HTMLElement>("[data-word]");
  const own = root?.querySelector<HTMLElement>("[data-own]");
  const ink = root?.querySelector<HTMLElement>("[data-ink]");
  const cells = root?.querySelector<HTMLElement>("[data-cells]");
  const app = document.getElementById("root");
  if (!root || !ground || !bloom || !word || !own || !ink || !cells || !app) return;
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
  // A wordmark the page shows: some are drawn only to be measured, hidden. Their own opacity is
  // the opening's (`frame.ts`), so it doesn't count.
  const shown = () => {
    for (const landing of landings) {
      const box = landing.getBoundingClientRect();
      const inside =
        box.right > 0 && box.bottom > 0 && box.left < innerWidth && box.top < innerHeight;
      const visible = landing.checkVisibility?.({ visibilityProperty: true }) ?? true;
      if (box.width > 0 && box.height > 0 && inside && visible) return box;
    }
    return null;
  };
  // The app opens out of the word's middle, the bloom's middle flying with the word's, and the
  // ground it hasn't opened thins away (`bloomOf`, `bloomAt` in stemcells/brand/opening.ts); the
  // word keeps a ground of its own until it lands or has faded. Transforms and opacity only.
  const open = (target: DOMRect | null) => {
    const from = word.getBoundingClientRect();
    const x = from.left + from.width / 2;
    const y = from.top + from.height / 2;
    const toX = target === null ? x : target.left + target.width / 2;
    const toY = target === null ? y : target.top + target.height / 2;
    const width = innerWidth;
    const height = innerHeight;
    const reach = Math.max(
      Math.hypot(toX, toY),
      Math.hypot(width - toX, toY),
      Math.hypot(toX, height - toY),
      Math.hypot(width - toX, height - toY),
    );
    const radius = Math.ceil(Math.hypot(width, height));
    const full = reach / (radius * (1 - config.soft));
    const timing = { duration: config.bloom, easing: config.bloomCurve, fill: "forwards" } as const;
    const [disc, ...sheets] = Array.from(bloom.children) as HTMLElement[];
    if (!disc || sheets.length !== 4) return leave(false);
    Object.assign(disc.style, {
      left: `${x - radius}px`,
      top: `${y - radius}px`,
      width: `${radius * 2}px`,
      height: `${radius * 2}px`,
      backgroundImage: `radial-gradient(closest-side, transparent ${((1 - config.soft) * 100).toFixed(2)}%, var(--opening-ground) 100%)`,
    });
    // `bloomAt` in stemcells/brand/opening.ts, in steps: wide at first, round at the end.
    const steps = Array.from({ length: 11 }, (_, index) => {
      const progress = index / 10;
      const scaleY = full * progress;
      const scaleX = scaleY * (1 + (config.wide - 1) * (1 - progress));
      return {
        offset: progress,
        dx: (toX - x) * progress,
        dy: (toY - y) * progress,
        scaleX: Math.max(scaleX, 0.001),
        scaleY: Math.max(scaleY, 0.001),
        edgeX: radius * scaleX - config.seam,
        edgeY: radius * scaleY - config.seam,
      };
    });
    disc.animate(
      steps.map((at) => ({
        offset: at.offset,
        transform: `translate(${at.dx}px, ${at.dy}px) scale(${at.scaleX}, ${at.scaleY})`,
      })),
      timing,
    );
    const edges: ReadonlyArray<(at: (typeof steps)[number]) => string> = [
      (at) => `translateY(${y + at.dy - at.edgeY - height}px)`,
      (at) => `translateY(${y + at.dy + at.edgeY}px)`,
      (at) => `translateX(${x + at.dx - at.edgeX - width}px)`,
      (at) => `translateX(${x + at.dx + at.edgeX}px)`,
    ];
    sheets.forEach((sheet, index) => {
      const edge = edges[index]!;
      sheet.animate(
        steps.map((at) => ({ offset: at.offset, transform: edge(at) })),
        timing,
      );
    });
    const thinning = bloom.animate(
      [
        { opacity: 1 },
        { opacity: 1, offset: config.thinFrom },
        { opacity: 0, offset: config.thinTo },
        { opacity: 0 },
      ],
      timing,
    );
    thinning.onfinish = end;
    own.animate(
      [
        { opacity: 1 },
        { opacity: 1, offset: target === null ? config.ownFades : config.ownLands },
        { opacity: 0 },
      ],
      timing,
    );
    // In the same frame the plain ground gives way to the bloom's, which starts closed.
    bloom.hidden = false;
    ground.hidden = true;
    if (target === null) {
      ink.animate(
        [{ opacity: 1 }, { opacity: 0, offset: config.wordGone }, { opacity: 0 }],
        timing,
      );
      return;
    }
    word.animate(
      [
        { transform: "none" },
        {
          transform: `translate(${toX - x}px, ${toY - y}px) scale(${target.height / from.height})`,
        },
      ],
      timing,
    );
  };
  const leave = (fly: boolean) => {
    standing = false;
    mark(holds === 0 ? "complete" : "capped");
    root.style.pointerEvents = "none";
    root.style.setProperty("-webkit-app-region", "no-drag");
    if (!fly || reduced) {
      root.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: config.fade,
        easing: config.fadeCurve,
        fill: "forwards",
      }).onfinish = end;
      return;
    }
    open(shown());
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
  if (reduced) out();
  else {
    // The first frame stands tucked (`frame.ts`); the reveal runs from there to the whole word.
    word.style.transform = "none";
    cells.style.transform = "none";
    const timing = { duration: config.reveal, easing: config.revealCurve } as const;
    cells.animate([{ transform: `translateX(${-config.tuck}px)` }, { transform: "none" }], timing);
    word.animate(
      [{ transform: `translateX(${config.tuck / 2}px)` }, { transform: "none" }],
      timing,
    ).onfinish = out;
  }
}
