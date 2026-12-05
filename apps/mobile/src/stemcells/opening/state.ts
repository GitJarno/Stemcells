// Where the opening stands (`Opening.tsx` draws it): the word stands at the middle while the
// first screen is still being made, flies into the header's wordmark once it is complete (or
// fades, with no wordmark shown or under Reduce Motion), and is gone. What it waits for holds it.
import { useSyncExternalStore } from "react";

export type OpeningPhase = "standing" | "flying" | "fading" | "gone";

/** A wordmark the word can land on: where it stands in the window, or null while it isn't shown. */
export interface Landing {
  readonly measure: () => Promise<Rect | null>;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export function createOpening() {
  let phase: OpeningPhase = "standing";
  let holds = 0;
  const started = Date.now();
  /** When each step came, in ms from the start: for a lab's eyes, and for tests. */
  const marks: Array<readonly [string, number]> = [];
  const landings = new Set<Landing>();
  const listeners = new Set<() => void>();
  const changed = () => {
    for (const listener of listeners) listener();
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  return {
    subscribe,
    phase: () => phase,
    marks: () => marks,
    mark: (name: string) => {
      marks.push([name, Date.now() - started]);
    },
    /** Nothing holds the word: the first screen is complete. */
    complete: () => holds === 0,
    /**
     * Something the first screen still waits for. The returned release is safe to call twice; a
     * hold taken once the word has flown holds nothing.
     */
    hold: () => {
      if (phase !== "standing") return () => {};
      let held = true;
      holds += 1;
      changed();
      return () => {
        if (!held) return;
        held = false;
        holds -= 1;
        changed();
      };
    },
    /** The header's wordmark, while it is mounted. */
    land: (landing: Landing) => {
      landings.add(landing);
      changed();
      return () => {
        landings.delete(landing);
      };
    },
    /** A wordmark is mounted for the word to land on. */
    landed: () => landings.size > 0,
    /** Where the word lands: the first wordmark in the window, or null with none shown. */
    async target(window: { readonly width: number; readonly height: number }) {
      for (const landing of landings) {
        const rect = await landing.measure();
        if (rect === null || rect.width <= 0 || rect.height <= 0) continue;
        if (rect.x + rect.width <= 0 || rect.y + rect.height <= 0) continue;
        if (rect.x >= window.width || rect.y >= window.height) continue;
        return rect;
      }
      return null;
    },
    fly: () => {
      if (phase !== "standing") return;
      phase = "flying";
      changed();
    },
    fade: () => {
      if (phase !== "standing") return;
      phase = "fading";
      changed();
    },
    end: () => {
      if (phase === "gone") return;
      phase = "gone";
      changed();
    },
  };
}

export const opening = createOpening();

export function useOpeningPhase(): OpeningPhase {
  return useSyncExternalStore(opening.subscribe, opening.phase);
}

/** Whether the header's wordmark shows: not while the opening's word stands for it or flies to it. */
export function useWordmarkShown(): boolean {
  const phase = useOpeningPhase();
  return phase === "fading" || phase === "gone";
}
