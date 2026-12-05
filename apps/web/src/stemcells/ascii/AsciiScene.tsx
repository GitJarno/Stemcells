// The new chat's scene in a pane, as the phone's: the ASCII motor (`play.ts`) across the chat's top,
// the headline on its lower shore (`stage.ts`). It plays in the pane that has the window's input
// while in sight, else holds a still frame; sent words let it go over the chat that takes its place
// (`leaves`). Where WebGL2 isn't, Aski stands instead (`fallback`).

import {
  type ReactNode,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import { channels } from "../aski/stage/colour";
import { toneTokenOf } from "../glow/light";
import { type Sight, watchSight } from "../motion/sight";
import { openingStands } from "../opening/handle";
import { reducedMotion } from "../tokens/motion";
import { composerOverlayOf, observeResize } from "../upstream/askiPerch";
import {
  type DraftProject,
  useChatsIn,
  useDraftDriver,
  useDraftWriting,
  useIsCasualDraft,
  useOwnsChatWindowInput,
  watchDraft,
} from "../upstream/pond";
import { type Playing, play } from "./play";
import { type FromPage, type PageSetup, type Rgb, type SceneName, TAKEN } from "./protocol";
import { stageLayout } from "./stage";
import "./stage.css";

/** The scenes' type, as the phone's: small, so characters read as texture and figures as drawings. */
const FONT = { family: "Menlo, ui-monospace, monospace", size: 7, line: 8.5 } as const;

/** The theme's ink, Aski's gold and the agent's tone, as the stage's box paints them now. */
function coloursOf(box: HTMLElement, driver: string | null) {
  const style = getComputedStyle(box);
  const rgb = (colour: string): Rgb => channels(colour).rgb;
  return {
    ink: rgb(style.color),
    living: rgb(style.getPropertyValue("--sc-needs-you")),
    tone: rgb(style.getPropertyValue(toneTokenOf(driver))),
  };
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(reducedMotion);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Follows the system's Reduce Motion, so the scene holds one still frame under it.
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const changed = () => setReduced(query.matches);
    query.addEventListener("change", changed);
    return () => query.removeEventListener("change", changed);
  }, []);
  return reduced;
}

/** The draft's last words a scene hears: enough for the few it answers (`scene.ts`, spells). */
const HEARD = 160;

/**
 * A sent scene's canvas leaves its pane for the page, where it stood: upstream takes the hero down
 * the moment words are sent, and the scene finishes leaving over the chat. Returns the way back,
 * for a draft that stays.
 */
function leaves(canvas: HTMLCanvasElement): () => void {
  const home = canvas.parentElement;
  const at = canvas.getBoundingClientRect();
  canvas.setAttribute("data-stemcells-pond-leaving", "");
  for (const side of ["left", "top", "width", "height"] as const)
    canvas.style.setProperty(side, `${at[side]}px`);
  document.body.append(canvas);
  return () => {
    canvas.removeAttribute("data-stemcells-pond-leaving");
    canvas.removeAttribute("style");
    if (home?.isConnected) home.append(canvas);
    else canvas.remove();
  };
}

/** The stage's own element, which stands first in upstream's composer overlay. */
function stageElement(): HTMLElement {
  const element = document.createElement("div");
  element.setAttribute("data-stemcells-stage", "");
  return element;
}

export function AsciiScene(props: {
  readonly draftId: string;
  readonly environmentId: string;
  readonly projectRef: DraftProject | null;
  /** The headline, on the scene's lower shore. */
  readonly children: ReactNode;
  /** What stands instead where the scene can't: Aski over the headline, where upstream hangs it. */
  readonly fallback: ReactNode;
}) {
  const casual = useIsCasualDraft(props.projectRef);
  const scene: SceneName = casual ? "fireside" : "pond";
  // The casual chats before this one: a star each over the fire.
  const past = useChatsIn(casual ? props.projectRef : null);
  const writing = useDraftWriting(props.draftId);
  const driver = useDraftDriver(props.draftId, props.environmentId);
  const owns = useOwnsChatWindowInput();
  const reduced = useReducedMotion();
  const anchor = useRef<HTMLSpanElement>(null);
  const [stage] = useState(stageElement);
  const [box, setBox] = useState<HTMLElement | null>(null);
  const [failed, setFailed] = useState(false);
  const [sight, setSight] = useState<Sight>("hidden");
  const [seen, setSeen] = useState(false);
  if (!seen && sight !== "hidden") setSeen(true);
  const held = !owns || sight !== "focused";
  const playing = useRef<NonNullable<Playing> | null>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Stands the stage first in upstream's composer overlay, which fills the chat, sized to the overlay before paint.
  useLayoutEffect(() => {
    const at = anchor.current;
    if (at === null || failed) return;
    const overlay = composerOverlayOf(at);
    // With no overlay (upstream moved it), the headline stands where upstream put it, with no scene.
    if (overlay === null) {
      at.after(stage);
      return () => stage.remove();
    }
    // First, so the headline comes before the composer for focus, as it did.
    overlay.prepend(stage);
    overlay.setAttribute("data-stemcells-staged", "");
    const fit = () => {
      const layout = stageLayout(overlay.clientHeight);
      stage.style.setProperty("--sc-stage-scene", `${layout.scene}px`);
      stage.style.setProperty("--sc-stage-headline", `${layout.headline}px`);
    };
    fit();
    const unobserve = observeResize(overlay, fit);
    return () => {
      unobserve();
      overlay.removeAttribute("data-stemcells-staged");
      stage.remove();
    };
  }, [stage, failed]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Follows whether the scene can be seen, so it plays only in sight.
  useEffect(() => (box === null ? undefined : watchSight(box, setSight)), [box]);

  const setupNow = useEffectEvent((element: HTMLElement): PageSetup => ({
    ...coloursOf(element, driver),
    reduced,
    font: FONT,
    scene,
    past,
    whole: openingStands(),
  }));
  const tellAll = useEffectEvent((scenes: NonNullable<Playing>) => {
    scenes.hear({ type: "hold", on: held });
    scenes.hear({ type: "writing", on: writing });
  });
  const toneNow = useEffectEvent((element: HTMLElement) => coloursOf(element, driver).tone);
  const paint = useEffectEvent(() => {
    if (box !== null) playing.current?.hear({ type: "paint", ...coloursOf(box, driver) });
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Starts the motor once the scene is first in sight, hears the draft's keys and the theme while it plays, and ends it with the stage, letting its GPU context go.
  useEffect(() => {
    if (box === null || !seen || box.clientHeight === 0) return;
    const canvas = document.createElement("canvas");
    box.append(canvas);
    let mounted = true;
    let ended = false;
    let back: (() => void) | null = null;
    const end = () => {
      if (ended) return;
      ended = true;
      scenes?.stop();
      canvas.remove();
    };
    /** A scene that left comes home to a draft still here, or ends with a stage that is gone. */
    const left = () => {
      back?.();
      back = null;
      if (!mounted) end();
    };
    const say = (message: FromPage) => {
      if (message.type === "ready") canvas.setAttribute("data-ready", "");
      else if (message.type === "failed") setFailed(true);
      else if (message.type === "gone") left();
    };
    const scenes = play(setupNow(box), { canvas, say });
    if (scenes === null) {
      canvas.remove();
      return;
    }
    playing.current = scenes;
    tellAll(scenes);
    // A pane resized redraws at once, so a held scene is never stretched.
    const unobserve = observeResize(box, scenes.draw);
    // A key typed is a bubble at the koi's mouth, heard outside React so typing renders nothing.
    const unwatch = watchDraft(props.draftId, {
      words: (words, grew) => {
        if (grew) scenes.hear({ type: "key" });
        scenes.hear({ type: "words", text: words.slice(-HEARD) });
      },
      sent: (words) => {
        scenes.hear({ type: "send", words, tone: toneNow(box) });
        if (!scenes.leaving || back !== null) return;
        back = leaves(canvas);
        // A scene that never says it left must not stay over the chat.
        window.setTimeout(left, (TAKEN + 2) * 1000);
      },
    });
    // A theme sets its id, the dark class and its palette on the root.
    const themed = new MutationObserver(paint);
    themed.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-skin", "data-theme-id", "class", "style"],
    });
    return () => {
      mounted = false;
      themed.disconnect();
      unwatch();
      unobserve();
      playing.current = null;
      if (back === null) end();
    };
  }, [box, seen, props.draftId]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Holds the scene out of sight and in every pane but the one with the window's input.
  useEffect(() => playing.current?.hear({ type: "hold", on: held }), [held]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Tells the scene when motion is reduced, so it holds one still.
  useEffect(() => playing.current?.hear({ type: "reduced", on: reduced }), [reduced]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Words in the field call the koi.
  useEffect(() => playing.current?.hear({ type: "writing", on: writing }), [writing]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The draft turning casual or back changes the scene; one decodes into the other.
  useEffect(() => playing.current?.hear({ type: "scene", name: scene, past }), [scene, past]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The scene's colours follow the chosen agent.
  useEffect(() => {
    if (box !== null) playing.current?.hear({ type: "paint", ...coloursOf(box, driver) });
  }, [box, driver]);

  return (
    <>
      <span ref={anchor} hidden />
      {failed
        ? props.fallback
        : createPortal(
            <>
              <div ref={setBox} data-stemcells-pond="" aria-hidden />
              <div data-stemcells-stage-spacer="" />
              <div data-stemcells-stage-headline="" className="chat-composer-lane w-full">
                <div className="mx-auto w-full max-w-(--chat-content-max-width)">
                  {props.children}
                </div>
              </div>
            </>,
            stage,
          )}
    </>
  );
}
