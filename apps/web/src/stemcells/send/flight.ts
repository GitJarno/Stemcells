/**
 * The send's flight on the Mac (`motion/sendFlight.ts`): ghosts of the typed words and the tray's
 * pictures, in a layer over the window, fly to the new message, reading where its bubble and
 * pictures stand every frame while the timeline scrolls to the turn. The message shows as they
 * land. A send that makes no message in the timeline (queued, refused) lets its ghosts go.
 */

import {
  type Box,
  flightAt,
  flightLength,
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

interface Launch {
  readonly form: HTMLElement;
  readonly column: HTMLElement;
  readonly editor: HTMLElement;
  /** The editor with its placeholder, which upstream draws beside it in one grid. */
  readonly field: HTMLElement;
  readonly text: string;
  /** The typed words' box and look, or null for a send of pictures alone. */
  readonly words: { readonly box: Box; readonly look: Partial<CSSStyleDeclaration> } | null;
  readonly pictures: ReadonlyArray<Picture>;
  readonly before: ReadonlySet<string>;
}

const boxOf = (element: Element): Box => {
  const rect = element.getBoundingClientRect();
  return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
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
    words: text === "" ? null : wordsOf(editor),
    pictures,
    before: new Set(userRows(column).map((row) => row.dataset.messageId ?? "")),
  };
}

/** The grid upstream lays the editor and its placeholder in, one over the other. */
function fieldOf(editor: HTMLElement): HTMLElement {
  let at: HTMLElement | null = editor.parentElement;
  for (let step = 0; at && step < 4; step++, at = at.parentElement) {
    if (getComputedStyle(at).display === "grid") return at;
  }
  return editor;
}

/** The typed words' first line and look, so the ghost lies exactly on them and wraps as they did. */
function wordsOf(editor: HTMLElement) {
  const line = editor.querySelector("p") ?? editor;
  const look = getComputedStyle(line);
  return {
    box: boxOf(line),
    look: { font: look.font, letterSpacing: look.letterSpacing, color: look.color },
  };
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
    userRows(launch.column).find((row) => !launch.before.has(row.dataset.messageId ?? ""));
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

  constructor(launch: Launch) {
    this.#launch = launch;
    const root = this.#root;
    root.setAttribute("aria-hidden", "true");
    root.inert = true;
    Object.assign(root.style, {
      position: "fixed",
      inset: "0",
      pointerEvents: "none",
      zIndex: "60",
      contain: "strict",
    });
    this.#words = launch.words === null ? null : this.#wordsGhost(launch.words);
    // The ghost stands in for the typed words, which may still show for a frame, and the
    // placeholder waits under it until the words have risen off.
    if (launch.words) launch.field.style.opacity = "0";
    this.#pictures = launch.pictures.map((picture) => this.#pictureGhost(picture));
    document.body.append(root);
  }

  #place(element: HTMLElement, box: Box, sized: boolean): void {
    element.style.transform = `translate3d(${box.x}px, ${box.y}px, 0)`;
    if (sized) {
      element.style.width = `${box.width}px`;
      element.style.height = `${box.height}px`;
    }
  }

  #wordsGhost(words: NonNullable<Launch["words"]>): HTMLElement {
    const ghost = document.createElement("div");
    ghost.textContent = this.#launch.text;
    Object.assign(ghost.style, words.look, {
      position: "absolute",
      left: "0",
      top: "0",
      width: `${words.box.width}px`,
      whiteSpace: "pre-wrap",
      overflowWrap: "anywhere",
    });
    this.#place(ghost, words.box, false);
    this.#root.append(ghost);
    return ghost;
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

  /** Flies to `row`'s bubble and pictures, wherever they stand each frame, and shows the row. */
  fly(row: HTMLElement): void {
    const launch = this.#launch;
    const bubble = row.querySelector<HTMLElement>(FLIGHT_HOOKS.bubble);
    const body = row.querySelector<HTMLElement>(FLIGHT_HOOKS.body);
    const landings = () => [...row.querySelectorAll<HTMLImageElement>(FLIGHT_HOOKS.picture)];
    row.style.opacity = "0";
    const look = bubble && launch.words ? this.#bubbleGhost(bubble) : null;
    const viewport = boxOf(launch.column);
    const placed = performance.now();
    let begun: number | null = null;
    let length: number = SEND_FLIGHT.least;
    let fromBubble: Box | null = null;
    const step = (now: number) => {
      if (!row.isConnected) {
        row.style.opacity = "";
        this.leave();
        return;
      }
      const at = bubble ? boxOf(bubble) : boxOf(row);
      const words = body ? boxOf(body) : at;
      if (begun === null) {
        // The timeline places a new row a layout later: hold at the composer until it is in view.
        const inView = at.y + at.height > viewport.y && at.y < viewport.y + viewport.height;
        if (!inView) {
          if (now - placed > SEND_FLIGHT.wait) {
            row.style.opacity = "";
            this.leave();
          } else requestAnimationFrame(step);
          return;
        }
        begun = now;
        const from = launch.words?.box ?? launch.pictures[0]?.box ?? at;
        length = flightLength(wayBetween(from, words));
        fromBubble = launch.words
          ? {
              x: launch.words.box.x - (words.x - at.x),
              y: launch.words.box.y - (words.y - at.y),
              width: at.width,
              height: at.height,
            }
          : at;
      }
      const elapsed = now - begun;
      if (launch.field.style.opacity === "0" && elapsed >= length * SEND_FLIGHT.placeholder) {
        launch.field.style.opacity = "";
        launch.field.animate({ opacity: [0, 1] }, timed("fade"));
      }
      const t = Math.min(1, elapsed / length);
      if (this.#words && launch.words) {
        const box = flightAt(launch.words.box, { ...words, width: launch.words.box.width }, t);
        this.#place(this.#words, box, false);
        this.#words.style.opacity = `${1 - within(t, SEND_FLIGHT.words)}`;
      }
      if (look && fromBubble) {
        const box = flightAt(fromBubble, at, t);
        this.#place(look.fill, box, true);
        this.#place(look.clone, box, true);
        look.fill.style.opacity = `${within(t, SEND_FLIGHT.fill)}`;
        look.clone.style.opacity = `${within(t, SEND_FLIGHT.words)}`;
      }
      const targets = landings();
      let flying = t < 1;
      this.#pictures.forEach((ghost, index) => {
        const target = targets[Math.min(index, targets.length - 1)];
        const own = Math.min(1, Math.max(0, (elapsed - pictureDelay(index)) / length));
        if (own < 1) flying = true;
        const from = launch.pictures[index]?.box;
        if (!target || !from) return;
        this.#place(ghost, flightAt(from, boxOf(target), own), true);
      });
      if (flying) requestAnimationFrame(step);
      else this.#land(row);
    };
    requestAnimationFrame(step);
  }

  /** The bubble as it will look, its fill apart so the words can arrive before it fills. */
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
    const clone = bubble.cloneNode(true) as HTMLElement;
    clone.removeAttribute("data-user-message-bubble");
    clone.querySelectorAll("[id]").forEach((element) => element.removeAttribute("id"));
    clone.querySelectorAll<HTMLElement>("img, video").forEach((media) => {
      media.style.visibility = this.#launch.pictures.length > 0 ? "hidden" : "";
    });
    Object.assign(clone.style, {
      position: "absolute",
      left: "0",
      top: "0",
      margin: "0",
      maxWidth: "none",
      boxSizing: "border-box",
      background: "transparent",
      opacity: "0",
      font: style.font,
      color: style.color,
    });
    this.#root.append(fill, clone);
    return { fill, clone };
  }

  /** The message shows where the ghosts stand, on Change, and they go. */
  #land(row: HTMLElement): void {
    this.#launch.field.style.opacity = "";
    const cross = timed("flick");
    row.style.opacity = "";
    row.animate({ opacity: [0, 1] }, cross);
    const out = this.#root.animate({ opacity: [1, 0] }, { ...cross, fill: "forwards" });
    void out.finished.then(
      () => this.#root.remove(),
      () => this.#root.remove(),
    );
  }

  /** No message to fly to: the ghosts fade where they stand, on Leave. */
  leave(): void {
    this.#launch.field.style.opacity = "";
    const out = this.#root.animate({ opacity: [1, 0] }, { ...timed("leave"), fill: "forwards" });
    void out.finished.then(
      () => this.#root.remove(),
      () => this.#root.remove(),
    );
  }
}
