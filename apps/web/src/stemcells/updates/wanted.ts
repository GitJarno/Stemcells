/**
 * The person's one click on Update. From there the update gets ready on its own and restarts
 * Stemcells once no Cell is at work, since a restart ends every Cell's turn (`UpdateBanner.tsx`).
 * Restart now forces it: the restart comes as soon as the update is ready, whoever is at work.
 * A step that fails or is refused hands the click back.
 */
import { create } from "zustand";

import type { UpdateStep } from "../upstream/updates";

type UpdateAct = "download" | "restart";

export const useUpdateWanted = create<{
  readonly wanted: boolean;
  /** The bridge step under way. */
  readonly taking: UpdateAct | null;
  /** The last step that went through for this want, and the version it took. */
  readonly taken: { readonly act: UpdateAct; readonly version: string | null } | null;
  /** Restart now: the restart doesn't wait for the Cells. */
  readonly forced: boolean;
}>(() => ({ wanted: false, taking: null, taken: null, forced: false }));

export function wantUpdate(): void {
  useUpdateWanted.setState({ wanted: true, taken: null, forced: false });
}

export function forceUpdate(): void {
  useUpdateWanted.setState({ wanted: true, forced: true });
}

/**
 * One bridge step at a time: the desktop refuses a step while another runs. A step that fails,
 * or comes due again for the version it took, drops the want, so the column offers its button
 * rather than retrying; a newer main is a new version, and the one click carries on to it.
 */
export async function takeUpdateStep(
  act: UpdateAct,
  version: string | null,
  run: () => Promise<boolean>,
): Promise<void> {
  const { taking, taken } = useUpdateWanted.getState();
  if (taking !== null) return;
  if (taken?.act === act && taken.version === version) {
    useUpdateWanted.setState({ wanted: false, forced: false });
    return;
  }
  useUpdateWanted.setState({ taking: act });
  let through = false;
  try {
    through = await run();
  } finally {
    useUpdateWanted.setState(
      through
        ? { taking: null, taken: { act, version } }
        : { taking: null, wanted: false, forced: false },
    );
  }
}

/**
 * The Cells whose turn a restart would end: flying, or holding their run open on an ask.
 * Null until that's known.
 */
export interface AtWork {
  readonly flying: number;
  readonly asking: number;
}

const heldBy = (atWork: AtWork) => atWork.flying + atWork.asking;

/** What a wanted update does next. */
export function nextUpdateAct(
  step: UpdateStep | null,
  atWork: AtWork | null,
  forced: boolean,
): UpdateAct | null {
  if (step === "download") return "download";
  if (step === "restart" && (forced || (atWork !== null && heldBy(atWork) === 0))) return "restart";
  return null;
}

/** What the column says about the update, and the one thing it offers. */
export interface UpdateView {
  /** Under "Stemcells gets better": how far it is, or what it waits for. */
  readonly line: string | null;
  /** Its progress, 0 to 100, while it gets ready. */
  readonly percent: number | null;
  /** A sentence over the action, when what happens next isn't plain. */
  readonly note: string | null;
  readonly act: "update" | "retry" | "restart-now" | null;
}

/** "1 Cell is flying", "2 Cells wait on your answer", "1 Cell is flying and 1 waits on your answer". */
function heldWords({ flying, asking }: AtWork): string {
  const asks = (count: number) => (count === 1 ? "waits" : "wait");
  const cells = (count: number) => `${count} ${count === 1 ? "Cell" : "Cells"}`;
  if (asking === 0) return `${cells(flying)} ${flying === 1 ? "is" : "are"} flying`;
  if (flying === 0) return `${cells(asking)} ${asks(asking)} on your answer`;
  return `${cells(flying)} ${flying === 1 ? "is" : "are"} flying and ${asking} ${asks(asking)} on your answer`;
}

/**
 * Who holds the restart, when it comes on its own, and what Restart now does to them. A flying
 * Cell picks up where it left off when `resumes` (the server continues interrupted Cells after a
 * restart); one asking keeps its question in its chat, since the server never continues a turn
 * that waits on the person.
 */
function heldNote(atWork: AtWork, resumes: boolean): string {
  const one = heldBy(atWork) === 1;
  const picksUp =
    !resumes || atWork.flying === 0
      ? ""
      : atWork.asking === 0
        ? one
          ? ", and it picks up where it left off"
          : ", and they pick up where they left off"
        : atWork.flying === 1
          ? ", and the flying Cell picks up where it left off"
          : ", and the flying Cells pick up where they left off";
  return `${heldWords(atWork)}. Stemcells restarts once ${one ? "that Cell lands" : "they land"}; Restart now stops ${one ? "it" : "them"}${picksUp}.`;
}

export function updateViewOf(input: {
  readonly status: string;
  readonly step: UpdateStep;
  readonly percent: number | null;
  readonly wanted: boolean;
  readonly forced: boolean;
  readonly atWork: AtWork | null;
  /** The server continues the Cells a restart stops, once it's back. */
  readonly resumes: boolean;
}): UpdateView {
  const { step, wanted, forced, atWork } = input;
  const held = atWork !== null && heldBy(atWork) > 0 ? atWork : null;
  if (input.status === "error" && !wanted) {
    return { line: "Couldn't update", percent: null, note: null, act: "retry" };
  }
  if (step === "download" && wanted) {
    return { line: "Updating…", percent: 0, note: null, act: null };
  }
  if (step === "downloading") {
    const percent = input.percent === null ? null : Math.floor(input.percent);
    const line = percent === null ? "Updating…" : `Updating… ${percent}%`;
    if (!wanted) return { line, percent: percent ?? 0, note: null, act: "update" };
    if (forced) {
      return {
        line,
        percent: percent ?? 0,
        note: "Stemcells restarts once it's ready.",
        act: null,
      };
    }
    return held === null
      ? { line, percent: percent ?? 0, note: null, act: null }
      : { line, percent: percent ?? 0, note: heldNote(held, input.resumes), act: "restart-now" };
  }
  if (step === "restart" && wanted) {
    return held === null || forced
      ? { line: "Restarting…", percent: null, note: null, act: null }
      : {
          line: "Restarts once your Cells land",
          percent: null,
          note: heldNote(held, input.resumes),
          act: "restart-now",
        };
  }
  return { line: null, percent: null, note: null, act: "update" };
}
