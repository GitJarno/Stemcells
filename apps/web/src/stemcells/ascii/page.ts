// The page the phone's web view runs (`apps/mobile/src/stemcells/ascii/AsciiScene.tsx`): the
// scenes (`play.ts`) in a canvas over the whole page, hearing the host's messages and saying
// theirs back as JSON.

import { play } from "./play.ts";
import type { FromPage, PageSetup, ToPage } from "./protocol.ts";

declare global {
  interface Window {
    __ASCII__?: PageSetup;
    /** The playing scenes, for a harness that draws chosen moments. */
    __ASCII_PLAYING__?: ReturnType<typeof inWebView>;
    ReactNativeWebView?: { postMessage: (message: string) => void };
  }
}

function inWebView(setup: PageSetup) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;touch-action:none";
  document.body.append(canvas);
  const say = (message: FromPage) =>
    window.ReactNativeWebView?.postMessage(JSON.stringify(message));
  const playing = play(setup, { canvas, say });
  if (playing === null) return null;
  const hear = (data: unknown) => {
    let message: ToPage;
    try {
      message = JSON.parse(String(data)) as ToPage;
    } catch {
      return;
    }
    playing.hear(message);
  };
  // iOS's web view says it on the window, Android's on the document.
  window.addEventListener("message", (event) => hear(event.data));
  document.addEventListener("message", (event) => hear((event as MessageEvent).data));
  window.addEventListener("resize", playing.draw);
  return playing;
}

if (window.__ASCII__) window.__ASCII_PLAYING__ = inWebView(window.__ASCII__);
