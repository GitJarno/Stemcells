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
  readonly rest: number;
  readonly cap: number;
  readonly flight: number;
  readonly flightCurve: string;
  readonly fade: number;
  readonly fadeCurve: string;
}

/** What the app reaches through `handle.ts` while the word stands. */
export interface OpeningHandle {
  /** Holds the word until the returned release: the first screen isn't complete yet. */
  readonly hold: () => () => void;
  /** A wordmark the word can land on, until the returned cleanup. */
  readonly land: (element: Element) => () => void;
}

export function runOpening(config: OpeningConfig): void {
  const root = document.getElementById("stemcells-opening");
  const ground = root?.querySelector<HTMLElement>("[data-ground]");
  const word = root?.querySelector<HTMLElement>("[data-word]");
  const cells = root?.querySelector<HTMLElement>("[data-cells]");
  const app = document.getElementById("root");
  if (!root || !ground || !word || !cells || !app) return;
  const page = document.documentElement;
  const opening = window as Window & { __stemcellsOpening?: OpeningHandle };
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const landings = new Set<Element>();
  let holds = 0;
  let revealed = false;
  let capped = false;
  let standing = true;

  const end = () => {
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
  const leave = (fly: boolean) => {
    standing = false;
    root.style.pointerEvents = "none";
    root.style.setProperty("-webkit-app-region", "no-drag");
    const target = fly && !reduced ? shown() : null;
    if (target === null) {
      root.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: config.fade,
        easing: config.fadeCurve,
        fill: "forwards",
      }).onfinish = end;
      return;
    }
    const from = word.getBoundingClientRect();
    const x = target.left + target.width / 2 - (from.left + from.width / 2);
    const y = target.top + target.height / 2 - (from.top + from.height / 2);
    const timing = {
      duration: config.flight,
      easing: config.flightCurve,
      fill: "forwards",
    } as const;
    ground.animate([{ opacity: 1 }, { opacity: 0 }], timing);
    word.animate(
      [
        { transform: "none" },
        { transform: `translate(${x}px, ${y}px) scale(${target.height / from.height})` },
      ],
      timing,
    ).onfinish = end;
  };
  // The word leaves once it has shown whole and the app has drawn its first screen: complete, or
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
    hold: () => {
      if (!standing) return () => {};
      let held = true;
      holds += 1;
      return () => {
        if (!held) return;
        held = false;
        holds -= 1;
        // After the commit that let go: a remount (React's strict mode, a changed dependency)
        // takes its hold again within it.
        queueMicrotask(settle);
      };
    },
    land: (element) => {
      landings.add(element);
      return () => landings.delete(element);
    },
  };

  const rested = () =>
    setTimeout(() => {
      revealed = true;
      settle();
    }, config.rest);
  if (reduced) rested();
  else {
    // The first frame stands tucked (`frame.ts`); the reveal runs from there to the whole word.
    word.style.transform = "none";
    cells.style.transform = "none";
    const timing = { duration: config.reveal, easing: config.revealCurve } as const;
    cells.animate([{ transform: `translateX(${-config.tuck}px)` }, { transform: "none" }], timing);
    word.animate(
      [{ transform: `translateX(${config.tuck / 2}px)` }, { transform: "none" }],
      timing,
    ).onfinish = rested;
  }
}
