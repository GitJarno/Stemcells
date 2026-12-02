// The grain scenes' lab page: a stand-in for a new chat (a scene, a headline, a composer) that plays
// the real scenes (`apps/web/src/stemcells/grain/play.ts`), so a look, a touch or a way out can be
// seen and recorded without the app. Its query says the scene, the theme, the date and the way out;
// `window.lab` lets a recorder keep the time and do what a person would.

import type { ExitName } from "../../../apps/web/src/stemcells/grain/exits.ts";
import {
  type GrainsPlaying,
  playGrains,
  type SceneName,
} from "../../../apps/web/src/stemcells/grain/play.ts";

const query = new URLSearchParams(location.search);
const scene = (query.get("scene") ?? "pond") as SceneName;
const light = query.get("theme") === "light";
const manual = query.has("manual");
const date = query.get("date");
const hour = query.get("hour");
const ground = light ? ([252, 252, 251] as const) : ([10, 10, 11] as const);
const ink = light ? "#17171a" : "#ececee";

document.body.style.cssText = `margin:0;height:100vh;overflow:hidden;background:rgb(${ground.join(",")});color:${ink};font:15px/1.4 -apple-system,system-ui,sans-serif`;
document.body.innerHTML = `
  <canvas id="grains" style="position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2"></canvas>
  <div id="surface" style="position:fixed;inset:0 0 auto 0"></div>
  <div id="cursor" style="position:fixed;width:18px;height:18px;margin:-10px 0 0 -10px;border-radius:50%;border:1.5px solid ${light ? "rgba(0,0,0,.55)" : "rgba(255,255,255,.7)"};z-index:3;display:none;transition:transform .12s"></div>
  <div id="label" style="position:fixed;left:18px;bottom:16px;z-index:3;font:12px ui-monospace,Menlo,monospace;opacity:.5"></div>
  <div id="chat" style="position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;padding:56px 24px 0;opacity:0;transition:opacity .25s">
    <div style="width:100%;max-width:720px;display:flex;flex-direction:column;gap:18px">
      <div id="said" style="align-self:flex-end;max-width:70%;padding:10px 14px;border-radius:16px;background:${light ? "#ecece9" : "#1c1c1f"}"></div>
      <div style="display:flex;gap:10px;align-items:center;opacity:.6"><span id="mark" style="width:14px;height:14px;border-radius:4px;background:rgb(61,64,238)"></span>Flying</div>
    </div>
  </div>
  <div id="headline" style="position:fixed;left:0;right:0;text-align:center;font-size:26px;font-weight:600;letter-spacing:-.01em;transition:opacity .2s">What should this Cell do?</div>
  <div style="position:fixed;left:0;right:0;bottom:22px;display:flex;justify-content:center;padding:0 24px;z-index:1">
    <div style="width:100%;max-width:720px;min-height:92px;box-sizing:border-box;border-radius:18px;padding:14px 16px;background:${light ? "#f1f1ee" : "#161618"};border:1px solid ${light ? "#e2e2de" : "#26262a"};position:relative">
      <div id="draft" style="min-height:22px;white-space:pre-wrap"></div>
      <div id="hint" style="position:absolute;left:16px;top:14px;opacity:.4">Ask anything</div>
      <div id="sendButton" style="position:absolute;right:12px;bottom:12px;width:30px;height:30px;border-radius:15px;background:${ink};opacity:.9"></div>
    </div>
  </div>`;

const canvas = document.querySelector<HTMLCanvasElement>("#grains")!;
const surface = document.querySelector<HTMLElement>("#surface")!;
const headline = document.querySelector<HTMLElement>("#headline")!;
const draft = document.querySelector<HTMLElement>("#draft")!;
const hint = document.querySelector<HTMLElement>("#hint")!;
const chat = document.querySelector<HTMLElement>("#chat")!;
const said = document.querySelector<HTMLElement>("#said")!;
const cursor = document.querySelector<HTMLElement>("#cursor")!;
const label = document.querySelector<HTMLElement>("#label")!;

/** The stage rule the app's scenes stand by (`ascii/stage.ts`). */
const stageOf = () => {
  const height = Math.round(Math.min(440, Math.max(220, innerHeight * 0.46)));
  return { x: 0, y: 0, width: innerWidth, height };
};
const lay = () => {
  const stage = stageOf();
  surface.style.height = `${stage.height}px`;
  headline.style.top = `${Math.round(stage.height * 0.88)}px`;
};
lay();
addEventListener("resize", lay);

let time = 1000;
const when = new Date(date ?? Date.now());
if (hour !== null) when.setHours(Math.floor(Number(hour)), (Number(hour) % 1) * 60);
const playing: GrainsPlaying | null = playGrains(
  {
    scene,
    living: [253, 190, 72],
    tone: [61, 64, 238],
    ground,
    reduced: false,
    pitch: Number(query.get("pitch") ?? 3),
    seed: Number(query.get("seed") ?? 7),
    date: when.getTime(),
    past: Number(query.get("past") ?? 9),
  },
  {
    canvas,
    stage: stageOf,
    say: (message) => {
      if (message.type === "taken") {
        headline.style.opacity = "0";
        chat.style.opacity = "1";
      }
      document.body.dataset.said = message.type;
    },
    ...(manual ? { clock: () => time } : {}),
  },
);

let text = "";
const write = (next: string) => {
  const grew = next.length > text.length;
  text = next;
  draft.textContent = next;
  hint.style.display = next ? "none" : "";
  playing?.hear({ type: "writing", on: next.trim().length > 0 });
  if (grew) playing?.hear({ type: "key" });
  playing?.hear({ type: "words", text: next });
};
const send = (exit?: ExitName) => {
  const words = text;
  said.textContent = words;
  const mark = document.querySelector<HTMLElement>("#mark")!.getBoundingClientRect();
  playing?.hear({
    type: "send",
    words,
    target: [mark.left + mark.width / 2, mark.top + mark.height / 2],
    ...(exit ? { exit } : {}),
  });
  write("");
};

if (!manual) {
  surface.addEventListener("pointermove", (e) =>
    playing?.hear({ type: "pointer", at: [e.clientX, e.clientY] }),
  );
  surface.addEventListener("pointerleave", () => playing?.hear({ type: "pointer", at: null }));
  surface.addEventListener("pointerdown", (e) =>
    playing?.hear({ type: "press", at: [e.clientX, e.clientY] }),
  );
  addEventListener("keydown", (e) => {
    if (e.key === "Enter") send((query.get("exit") as ExitName | null) ?? undefined);
    else if (e.key === "Backspace") write(text.slice(0, -1));
    else if (e.key.length === 1) write(text + e.key);
  });
}

declare global {
  interface Window {
    lab: {
      /** Draws the scene at a time of the recorder's own, in seconds from the start. */
      frame: (seconds: number) => void;
      write: (text: string) => void;
      send: (exit?: ExitName) => void;
      pointer: (at: readonly [number, number] | null) => void;
      press: (at: readonly [number, number]) => void;
      scene: (name: SceneName) => void;
      /** A note in the page's corner, so a recording says which version it shows. */
      label: (text: string) => void;
    };
  }
}
window.lab = {
  frame: (seconds) => {
    time = 1000 + seconds;
    playing?.frame(time);
  },
  write,
  send,
  pointer: (at) => {
    cursor.style.display = at ? "block" : "none";
    if (at) {
      cursor.style.left = `${at[0]}px`;
      cursor.style.top = `${at[1]}px`;
    }
    cursor.style.transform = "";
    playing?.hear({ type: "pointer", at });
  },
  press: (at) => {
    cursor.style.transform = "scale(0.6)";
    playing?.hear({ type: "press", at });
  },
  label: (text) => {
    label.textContent = text;
  },
  scene: (name) => playing?.hear({ type: "scene", name, past: 9 }),
};
