import { describe, expect, it, vi } from "vite-plus/test";

import {
  forceUpdate,
  nextUpdateAct,
  takeUpdateStep,
  updateViewOf,
  useUpdateWanted,
  wantUpdate,
} from "./wanted";

const none = { flying: 0, asking: 0 };

describe("nextUpdateAct", () => {
  it("restarts only once no Cell is at work, since a restart ends every turn", () => {
    expect(nextUpdateAct("restart", none, false)).toBe("restart");
    expect(nextUpdateAct("restart", { flying: 2, asking: 0 }, false)).toBeNull();
    expect(nextUpdateAct("restart", { flying: 0, asking: 1 }, false)).toBeNull();
    // Not known yet: the stream hasn't said, so it may be stopping someone.
    expect(nextUpdateAct("restart", null, false)).toBeNull();
  });

  it("restarts whoever is at work once the person forces it", () => {
    expect(nextUpdateAct("restart", { flying: 2, asking: 1 }, true)).toBe("restart");
    expect(nextUpdateAct("restart", null, true)).toBe("restart");
    expect(nextUpdateAct("downloading", { flying: 2, asking: 0 }, true)).toBeNull();
  });

  it("gets the update ready whatever the Cells are doing", () => {
    expect(nextUpdateAct("download", { flying: 3, asking: 0 }, false)).toBe("download");
  });
});

describe("forceUpdate", () => {
  it("lasts until a step fails, and a new Update click waits for the Cells again", async () => {
    forceUpdate();
    await takeUpdateStep("restart", "1.0.1", async () => false);
    expect(useUpdateWanted.getState()).toMatchObject({ wanted: false, forced: false });
    forceUpdate();
    wantUpdate();
    expect(useUpdateWanted.getState().forced).toBe(false);
  });
});

describe("takeUpdateStep", () => {
  it("takes one step at a time, and hands the click back when one doesn't go through", async () => {
    wantUpdate();
    let finish = (_through: boolean) => {};
    const download = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
    const install = vi.fn(async () => true);
    const downloading = takeUpdateStep("download", "1.0.1", download);
    // The state says the update is ready before the download's call returns.
    await takeUpdateStep("restart", "1.0.1", install);
    expect(install).not.toHaveBeenCalled();
    finish(false);
    await downloading;
    expect(useUpdateWanted.getState()).toMatchObject({ wanted: false, taking: null });
  });

  it("never takes a step twice for one click, even when the state says it's due again", async () => {
    wantUpdate();
    const download = vi.fn(async () => true);
    await takeUpdateStep("download", "1.0.1", download);
    expect(useUpdateWanted.getState().wanted).toBe(true);
    await takeUpdateStep("download", "1.0.1", download);
    expect(download).toHaveBeenCalledOnce();
    expect(useUpdateWanted.getState().wanted).toBe(false);
  });

  it("carries one click on to a newer main, so it lands the newest", async () => {
    wantUpdate();
    const download = vi.fn(async () => true);
    await takeUpdateStep("download", "1.0.1", download);
    // Main moved on while the build waited: the update offered is the newer one.
    await takeUpdateStep("download", "1.0.2", download);
    expect(download).toHaveBeenCalledTimes(2);
    expect(useUpdateWanted.getState().wanted).toBe(true);
  });
});

describe("updateViewOf", () => {
  const view = (input: Partial<Parameters<typeof updateViewOf>[0]>) =>
    updateViewOf({
      status: "available",
      step: "download",
      percent: null,
      wanted: false,
      forced: false,
      atWork: none,
      resumes: true,
      ...input,
    });

  it("offers one Update until the person takes it", () => {
    expect(view({}).act).toBe("update");
    expect(view({ status: "downloading", step: "downloading", percent: 41.7 })).toMatchObject({
      line: "Updating… 41%",
      act: "update",
    });
  });

  it("says what a wanted update waits for, and offers to restart now", () => {
    expect(
      view({
        status: "downloaded",
        step: "restart",
        wanted: true,
        atWork: { flying: 1, asking: 0 },
      }),
    ).toEqual({
      line: "Restarts once your Cells land",
      percent: null,
      note: "1 Cell is flying. Stemcells restarts once that Cell lands; Restart now stops it, and it picks up where it left off.",
      act: "restart-now",
    });
    expect(view({ status: "downloaded", step: "restart", wanted: true })).toMatchObject({
      line: "Restarting…",
      act: null,
    });
  });

  it("offers Restart now while the update still gets ready, and keeps to it once forced", () => {
    const downloading = {
      status: "downloading",
      step: "downloading",
      percent: 10,
      wanted: true,
    } as const;
    expect(view({ ...downloading, atWork: { flying: 2, asking: 0 } })).toMatchObject({
      note: "2 Cells are flying. Stemcells restarts once they land; Restart now stops them, and they pick up where they left off.",
      act: "restart-now",
    });
    expect(view({ ...downloading, atWork: { flying: 2, asking: 0 }, forced: true })).toMatchObject({
      note: "Stemcells restarts once it's ready.",
      act: null,
    });
  });

  it("never calls a Cell that waits on the person flying, nor promises its turn goes on", () => {
    const ready = { status: "downloaded", step: "restart", wanted: true } as const;
    expect(view({ ...ready, atWork: { flying: 0, asking: 1 } }).note).toBe(
      "1 Cell waits on your answer. Stemcells restarts once that Cell lands; Restart now stops it.",
    );
    expect(view({ ...ready, atWork: { flying: 1, asking: 2 } }).note).toBe(
      "1 Cell is flying and 2 wait on your answer. Stemcells restarts once they land; Restart now stops them, and the flying Cell picks up where it left off.",
    );
    expect(view({ ...ready, atWork: { flying: 1, asking: 0 }, resumes: false }).note).toBe(
      "1 Cell is flying. Stemcells restarts once that Cell lands; Restart now stops it.",
    );
  });
});
