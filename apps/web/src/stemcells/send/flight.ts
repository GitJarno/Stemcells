/**
 * The send's flight on the Mac (`motion/sendFlight.ts`): ghosts of the typed words and the tray's
 * pictures fly over the window to the new message, reading where it stands every frame while the
 * timeline scrolls. It shows under them as they land, then they go; a send that makes no message
 * here (queued, refused) lets them go where they stand.
 */

import {
  type Box,
  type Flight,
  flightAt,
  flightFor,
  pictureDelay,
  SEND_FLIGHT,
  wayBetween,
  within,
} from "../motion/sendFlight.ts";
import { reducedMotion, timed } from "../tokens/motion.ts";

export const FLIGHT_HOOKS = {
  form: "[data-chat-composer-form]",
  column: "[data-chat-column]",
  editor: '[data-testid="composer-editor"]',
  trayPicture: "[data-chat-composer-expanded-image] img",
  row: '[data-message-role="user"][data-message-id]',
  bubble: "[data-user-message-bubble]",
  body: "[data-user-message-body]",
  picture: "button.cursor-zoom-in img",
} as const;

interface Picture {
  readonly src: string;
  readonly box: Box;
  readonly radius: string;
}

/** How words look, and how they wrap: the ghost wraps as the editor did. */
interface Look {
  readonly font: string;
  readonly letterSpacing: string;
  readonly color: string;
  readonly whiteSpace: string;
  readonly overflowWrap: string;
  readonly wordBreak: string;
}

/**
 * The typed words: a copy of the editor's own, so they wrap and space as typed. `box` is their
 * first line where it stands unscrolled, `scroll` how far the editor had scrolled them, `seen`
 * the editor's box, the only place they showed, and `inset` where the first line sits in the copy.
 */
interface Typed {
  readonly copy: HTMLElement;
  readonly box: Box;
  readonly scroll: number;
  readonly seen: Box;
  readonly inset: { readonly x: number; readonly y: number };
  readonly look: Look;
}

interface Launch {
  readonly form: HTMLElement;
  readonly column: HTMLElement;
  readonly editor: HTMLElement;
  /** The editor with its placeholder, which upstream draws beside it in one grid. */
  readonly field: HTMLElement;
  readonly text: string;
  /** Null for a send of pictures alone. */
  readonly words: Typed | null;
  readonly pictures: ReadonlyArray<Picture>;
  readonly before: ReadonlySet<string>;
}

/** Rows a flight has taken, so a second send close behind flies to its own message. */
const taken = new WeakSet<HTMLElement>();
/** The flight whose words last left each field: only it hides and shows that field. */
const fieldHolder = new WeakMap<HTMLElement, Layer>();

const boxOf = (element: Element): Box => {
  const rect = element.getBoundingClientRect();
  return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
};

/** Where `element` stands, or `last` for a frame it has no box (re-rendered, not yet loaded). */
const boxOr = (element: Element | null | undefined, last: Box | null): Box | null => {
  if (!element?.isConnected) return last;
  const box = boxOf(element);
  return box.width === 0 || box.height === 0 ? last : box;
};

const easedOut = (p: number) => 1 - (1 - p) ** 2;

const lookOf = (element: Element): Look => {
  const style = getComputedStyle(element);
  return {
    font: style.font,
    letterSpacing: style.letterSpacing,
    color: style.color,
    whiteSpace: style.whiteSpace,
    overflowWrap: style.overflowWrap,
    wordBreak: style.wordBreak,
  };
};

const userRows = (column: HTMLElement) =>
  [...column.querySelectorAll<HTMLElement>(FLIGHT_HOOKS.row)].filter(
    (row) => row.dataset.messageId !== undefined,
  );

/** Reads what is about to be sent, before the composer clears; then flies it once it shows. */
export function sendFlight(origin: EventTarget | null | undefined): void {
  if (reducedMotion()) return;
  const launch = launchFrom(origin);
  if (launch !== null) watch(launch);
}

function launchFrom(origin: EventTarget | null | undefined): Launch | null {
  const start = origin instanceof Element ? origin : document.activeElement;
  const form = start?.closest<HTMLElement>(FLIGHT_HOOKS.form);
  const column = form?.closest<HTMLElement>(FLIGHT_HOOKS.column);
  const editor = form?.querySelector<HTMLElement>(FLIGHT_HOOKS.editor);
  if (!form || !column || !editor) return null;
  const text = editor.innerText.trim();
  const pictures = [...form.querySelectorAll<HTMLImageElement>(FLIGHT_HOOKS.trayPicture)]
    .filter((img) => (img.currentSrc || img.src) !== "")
    .map((img) => ({
      src: img.currentSrc || img.src,
      box: boxOf(img),
      radius: getComputedStyle(img).borderRadius,
    }));
  if (text === "" && pictures.length === 0) return null;
  return {
    form,
    column,
    editor,
    field: fieldOf(editor),
    text,
    words: text === "" ? null : typedIn(editor),
    pictures,
    before: new Set(userRows(column).map((row) => row.dataset.messageId ?? "")),
  };
}

function typedIn(editor: HTMLElement): Typed {
  const line = boxOf(editor.querySelector("p") ?? editor);
  const seen = boxOf(editor);
  const scroll = editor.scrollTop;
  const copy = editor.cloneNode(true) as HTMLElement;
  for (const name of ["id", "contenteditable", "role", "tabindex", "data-testid"]) {
    copy.removeAttribute(name);
  }
  for (const element of copy.querySelectorAll("[id]")) element.removeAttribute("id");
  for (const name of [...copy.attributes].map((attribute) => attribute.name)) {
    if (name.startsWith("aria-")) copy.removeAttribute(name);
  }
  // The editor's type is inherited from its composer, which the copy leaves behind.
  const type = getComputedStyle(editor);
  Object.assign(copy.style, {
    font: type.font,
    letterSpacing: type.letterSpacing,
    wordSpacing: type.wordSpacing,
    color: type.color,
    direction: type.direction,
    position: "absolute",
    left: "0",
    top: "0",
    margin: "0",
    width: `${seen.width}px`,
    height: "auto",
    minHeight: "0",
    maxHeight: "none",
    overflow: "visible",
  });
  return {
    copy,
    box: { ...line, y: line.y + scroll },
    scroll,
    seen,
    inset: { x: line.x - seen.x, y: line.y + scroll - seen.y },
    look: lookOf(editor.querySelector("p") ?? editor),
  };
}

/** Clips `element`, standing at `at`, to what shows through `window`: nothing outside it. */
function seenThrough(element: HTMLElement, at: Box, window: Box): void {
  const top = Math.max(0, window.y - at.y);
  const left = Math.max(0, window.x - at.x);
  const bottom = Math.max(0, at.y + at.height - (window.y + window.height));
  const right = Math.max(0, at.x + at.width - (window.x + window.width));
  element.style.clipPath = `inset(${top}px ${right}px ${bottom}px ${left}px)`;
}

/** The grid upstream lays the editor and its placeholder in, one over the other. */
function fieldOf(editor: HTMLElement): HTMLElement {
  let at: HTMLElement | null = editor.parentElement;
  for (let step = 0; at && step < 4; step++, at = at.parentElement) {
    if (getComputedStyle(at).display === "grid") return at;
  }
  return editor;
}

/** Each line of words in `element`: where it starts and how wide it is, from its corner. */
function linesOf(
  element: HTMLElement,
  inset = { x: 0, y: 0 },
): ReadonlyArray<{ x: number; y: number; width: number }> {
  const corner = element.getBoundingClientRect();
  const origin = { left: corner.left + inset.x, top: corner.top + inset.y };
  const lines: Array<{ x: number; y: number; right: number }> = [];
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) {
      if (rect.width === 0) continue;
      const x = rect.left - origin.left;
      const y = rect.top - origin.top;
      const line = lines.find((other) => Math.abs(other.y - y) < rect.height / 2);
      if (line) {
        line.x = Math.min(line.x, x);
        line.right = Math.max(line.right, x + rect.width);
      } else lines.push({ x, y, right: x + rect.width });
    }
  }
  return lines.map((line) => ({ x: line.x, y: line.y, width: line.right - line.x }));
}

/**
 * Whether the typed words, put at the message body's corner, lie on its words: the same look,
 * wrapped into the same lines. Then they fly as they are, with nothing to give way to.
 */
function wordsMatch(typed: Typed, body: HTMLElement | null): boolean {
  const text = body?.querySelector("p") ?? body;
  // Words the field had scrolled, or the message folds, show other lines than each other.
  if (!body || !text || typed.scroll > 0 || body.dataset.userMessageCollapsed === "true") {
    return false;
  }
  const theirs = lookOf(text);
  const { look } = typed;
  if (
    theirs.font !== look.font ||
    theirs.letterSpacing !== look.letterSpacing ||
    theirs.color !== look.color
  ) {
    return false;
  }
  const ours = linesOf(typed.copy, typed.inset);
  const landed = linesOf(body);
  // A hanging space at a wrap may count in one width and not the other.
  const space = Number.parseFloat(getComputedStyle(text).fontSize) / 2;
  return (
    ours.length === landed.length &&
    ours.every((line, index) => {
      const other = landed[index];
      return (
        other !== undefined &&
        Math.abs(line.x - other.x) < 1 &&
        Math.abs(line.y - other.y) < 1 &&
        Math.abs(line.width - other.width) < space
      );
    })
  );
}

/** Waits for the composer to clear and the message to show, then flies; lets go otherwise. */
function watch(launch: Launch): void {
  let layer: Layer | null = null;
  let done = false;
  let late: ReturnType<typeof setTimeout> | undefined;
  const finish = () => {
    done = true;
    observer.disconnect();
    clearTimeout(giveUp);
    clearTimeout(late);
  };
  const newRow = () =>
    userRows(launch.column).find(
      (row) => !launch.before.has(row.dataset.messageId ?? "") && !taken.has(row),
    );
  const look = () => {
    if (done) return;
    const row = newRow();
    const cleared =
      launch.editor.innerText.trim() === "" &&
      launch.form.querySelector(FLIGHT_HOOKS.trayPicture) === null;
    // Ghosts stand in before the first frame the composer shows empty, so nothing blinks.
    if ((cleared || row) && layer === null) {
      layer = new Layer(launch);
      late = setTimeout(() => {
        if (done || newRow()) return;
        // Cleared with no message to fly to: queued, or answered elsewhere.
        finish();
        layer?.leave();
      }, SEND_FLIGHT.wait);
    }
    if (row && layer) {
      taken.add(row);
      finish();
      layer.fly(row);
    }
  };
  const observer = new MutationObserver(look);
  observer.observe(launch.column, { childList: true, subtree: true, characterData: true });
  const giveUp = setTimeout(() => {
    finish();
    layer?.leave();
  }, SEND_FLIGHT.longest);
  look();
}

/** The ghosts: the typed words, and the bubble's look and fill once the message is there. */
class Layer {
  readonly #root = document.createElement("div");
  readonly #words: HTMLElement | null;
  readonly #pictures: ReadonlyArray<HTMLImageElement>;
  readonly #launch: Launch;
  #wordsHeight: number | undefined;
  #ending = false;

  constructor(launch: Launch) {
    this.#launch = launch;
    const root = this.#root;
    const pane = boxOf(launch.column);
    root.setAttribute("aria-hidden", "true");
    root.inert = true;
    Object.assign(root.style, {
      position: "fixed",
      inset: "0",
      pointerEvents: "none",
      zIndex: "60",
      contain: "strict",
      // Typed words wider than the bubble stay in their own chat, not over the one beside it.
      clipPath: `xywh(${pane.x}px ${pane.y}px ${pane.width}px ${pane.height}px)`,
    });
    // In the page first: the typed words' copy is measured as it goes in.
    document.body.append(root);
    // The words over the pictures, which may cross them on the way.
    this.#pictures = launch.pictures.map((picture) => this.#pictureGhost(picture));
    this.#words = launch.words === null ? null : this.#wordsGhost(launch.words);
    // The ghost stands in for the typed words, which may still show for a frame, and the
    // placeholder waits under it until the words have risen off.
    if (launch.words) {
      fieldHolder.set(launch.field, this);
      launch.field.style.opacity = "0";
    }
  }

  #place(element: HTMLElement, box: Box, sized: boolean): void {
    element.style.transform = `translate3d(${box.x}px, ${box.y}px, 0)`;
    if (sized) {
      element.style.width = `${box.width}px`;
      element.style.height = `${box.height}px`;
    }
  }

  #wordsGhost(words: Typed): HTMLElement {
    const ghost = words.copy;
    this.#root.append(ghost);
    this.#typed(words.box, words.seen);
    return ghost;
  }

  /** The typed words with their first line at `line`, showing only through `window`. */
  #typed(line: Box, window: Box): void {
    const typed = this.#launch.words;
    if (typed === null) return;
    const at = {
      x: line.x - typed.inset.x,
      y: line.y - typed.inset.y - typed.scroll,
      width: typed.seen.width,
      height: (this.#wordsHeight ??= typed.copy.offsetHeight),
    };
    this.#place(typed.copy, at, false);
    seenThrough(typed.copy, at, window);
  }

  #pictureGhost(picture: Picture): HTMLImageElement {
    const ghost = document.createElement("img");
    ghost.src = picture.src;
    ghost.alt = "";
    Object.assign(ghost.style, {
      position: "absolute",
      left: "0",
      top: "0",
      objectFit: "cover",
      borderRadius: picture.radius,
    });
    this.#place(ghost, picture.box, true);
    this.#root.append(ghost);
    return ghost;
  }

  /** Shows the field at `opacity`, or as upstream draws it at null, while this flight holds it. */
  #showField(opacity: number | null): void {
    const field = this.#launch.field;
    if (fieldHolder.get(field) !== this) return;
    if (opacity !== null) {
      field.style.opacity = `${opacity}`;
      return;
    }
    fieldHolder.delete(field);
    field.style.opacity = "";
  }

  /** Flies to `row`'s bubble and pictures, wherever they stand each frame, and shows the row. */
  fly(row: HTMLElement): void {
    const launch = this.#launch;
    const bubble = row.querySelector<HTMLElement>(FLIGHT_HOOKS.bubble);
    row.style.opacity = "0";
    const look = bubble && launch.words ? this.#bubbleGhost(bubble) : null;
    const viewport = boxOf(launch.column);
    const placed = performance.now();
    let begun: { readonly at: number; readonly flight: Flight; readonly matched: boolean } | null =
      null;
    let rose: number | null = null;
    let at: Box | null = null;
    let body: Box | null = null;
    const landings: Array<Box | null> = launch.pictures.map(() => null);
    const step = (now: number) => {
      if (!this.#root.isConnected) return;
      if (!row.isConnected) {
        this.leave();
        return;
      }
      at = boxOr(row.querySelector(FLIGHT_HOOKS.bubble) ?? row, at);
      body = boxOr(row.querySelector(FLIGHT_HOOKS.body), body);
      const words = body ?? at;
      if (begun === null) {
        // The timeline places a new row a layout later: hold at the composer until it is in view.
        const inView =
          at !== null && at.y + at.height > viewport.y && at.y < viewport.y + viewport.height;
        if (!inView || words === null || at === null) {
          if (now - placed > SEND_FLIGHT.wait) {
            row.style.opacity = "";
            this.leave();
          } else requestAnimationFrame(step);
          return;
        }
        const from = launch.words?.box ?? launch.pictures[0]?.box ?? at;
        begun = {
          at: now,
          flight: flightFor(wayBetween(from, words)),
          matched:
            launch.words !== null &&
            wordsMatch(launch.words, row.querySelector<HTMLElement>(FLIGHT_HOOKS.body)),
        };
        if (begun.matched) look?.hideWords();
      }
      if (at === null || words === null) {
        this.leave();
        return;
      }
      const { flight, matched } = begun;
      const elapsed = now - begun.at;
      // A message the timeline has yet to scroll up out from behind the composer: no ghost sinks
      // below where it left on the way to it.
      const sunk = launch.words ? Math.max(0, words.y - launch.words.box.y) : 0;
      // The placeholder's clock starts once the words can rise, so it never shows under them.
      if (sunk === 0) rose ??= now;
      this.#showField(rose === null ? 0 : within(now - rose, SEND_FLIGHT.placeholder, flight));
      if (this.#words && launch.words) {
        // The words show through a window flying from the field to the message's words as they
        // show, folded or not: never the lines the field had scrolled away or the message folds.
        const to = { ...words, y: words.y - sunk };
        this.#typed(
          flightAt(launch.words.box, to, elapsed, flight),
          flightAt(launch.words.seen, to, elapsed, flight),
        );
        if (!matched) {
          this.#words.style.opacity = `${1 - within(elapsed, SEND_FLIGHT.words, flight)}`;
        }
      }
      if (look) {
        look.follow(row.querySelector<HTMLElement>(FLIGHT_HOOKS.bubble), at);
        // It leaves the field at the bubble's own size, so it only fills, never grows.
        const fromBubble = launch.words
          ? {
              x: launch.words.box.x - (words.x - at.x),
              y: launch.words.box.y - (words.y - at.y),
              width: at.width,
              height: at.height,
            }
          : at;
        const box = flightAt(fromBubble, { ...at, y: at.y - sunk }, elapsed, flight);
        const filled = easedOut(within(elapsed, SEND_FLIGHT.fill, flight));
        this.#place(look.fill, box, true);
        this.#place(look.clone, box, true);
        look.fill.style.opacity = `${filled}`;
        // Matched, the clone carries only the bubble's other content, which fills in with it.
        look.clone.style.opacity = `${matched ? filled : within(elapsed, SEND_FLIGHT.words, flight)}`;
      }
      const targets = row.querySelectorAll<HTMLImageElement>(FLIGHT_HOOKS.picture);
      this.#pictures.forEach((ghost, index) => {
        landings[index] = boxOr(
          targets[Math.min(index, targets.length - 1)],
          landings[index] ?? null,
        );
        const from = launch.pictures[index]?.box;
        const to = landings[index];
        if (!from || !to) return;
        const risen = { ...to, y: Math.min(to.y, from.y) };
        this.#place(ghost, flightAt(from, risen, elapsed - pictureDelay(index), flight), true);
      });
      const last = pictureDelay(Math.max(0, this.#pictures.length - 1));
      if (!this.#ending && elapsed >= flight.length + last) this.#land(row);
      // Landed, the ghosts still follow the message until they have gone.
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /**
   * The bubble as it will look, its fill apart so the words can arrive before it fills. Copied
   * again whenever the bubble lays out anew: a long message folds a frame after it shows.
   */
  #bubbleGhost(bubble: HTMLElement) {
    const style = getComputedStyle(bubble);
    const fill = document.createElement("div");
    Object.assign(fill.style, {
      position: "absolute",
      left: "0",
      top: "0",
      opacity: "0",
      backgroundColor: style.backgroundColor,
      borderRadius: style.borderRadius,
    });
    let wordsHidden = false;
    const copyOf = (from: HTMLElement) => {
      const copy = from.cloneNode(true) as HTMLElement;
      copy.removeAttribute("data-user-message-bubble");
      copy.querySelectorAll("[id]").forEach((element) => element.removeAttribute("id"));
      copy.querySelectorAll<HTMLElement>("img, video").forEach((media) => {
        media.style.visibility = this.#launch.pictures.length > 0 ? "hidden" : "";
      });
      if (wordsHidden) {
        copy
          .querySelector<HTMLElement>(FLIGHT_HOOKS.body)
          ?.style.setProperty("visibility", "hidden");
      }
      Object.assign(copy.style, {
        position: "absolute",
        left: "0",
        top: "0",
        margin: "0",
        maxWidth: "none",
        boxSizing: "border-box",
        overflow: "hidden",
        background: "transparent",
        opacity: "0",
        font: style.font,
        color: style.color,
      });
      return copy;
    };
    let clone = copyOf(bubble);
    let copied = boxOf(bubble);
    // Under the words ghost, which stays on top as the bubble fills in round it.
    this.#root.prepend(fill, clone);
    return {
      fill,
      get clone() {
        return clone;
      },
      follow(now: HTMLElement | null, box: Box) {
        if (!now || (box.width === copied.width && box.height === copied.height)) return;
        copied = box;
        const next = copyOf(now);
        next.style.opacity = clone.style.opacity;
        clone.replaceWith(next);
        clone = next;
      },
      hideWords() {
        wordsHidden = true;
        clone
          .querySelector<HTMLElement>(FLIGHT_HOOKS.body)
          ?.style.setProperty("visibility", "hidden");
      },
    };
  }

  /** The message shows under its ghosts, on Change, and then they go, on Change. */
  #land(row: HTMLElement): void {
    this.#ending = true;
    const cross = { duration: SEND_FLIGHT.cross, easing: timed("flick").easing };
    row.style.opacity = "";
    const gone = () => {
      this.#showField(null);
      this.#root.remove();
    };
    const out = () =>
      this.#root.animate({ opacity: [1, 0] }, { ...cross, fill: "forwards" }).finished;
    void row
      .animate({ opacity: [0, 1] }, cross)
      .finished.then(out, out)
      .then(gone, gone);
  }

  /** No message to fly to: the ghosts fade where they stand, on Leave. */
  leave(): void {
    if (this.#ending) return;
    this.#ending = true;
    const field = this.#launch.field;
    if (fieldHolder.get(field) === this) {
      const shown = Number(field.style.opacity || 1);
      this.#showField(null);
      if (shown < 1) field.animate({ opacity: [shown, 1] }, timed("fade"));
    }
    const gone = () => this.#root.remove();
    const out = this.#root.animate({ opacity: [1, 0] }, { ...timed("leave"), fill: "forwards" });
    void out.finished.then(gone, gone);
  }
}
