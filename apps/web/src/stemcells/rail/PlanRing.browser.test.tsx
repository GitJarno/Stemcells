import "../upstream/appStyles";
import "../tokens/stemcells.css";
import "./rail.css";

import { describe, expect, it, vi } from "vite-plus/test";

import type { LimitPresentations } from "../upstream/limitAccounts";
import { render } from "../upstream/testRender";
import { PlanRing, PlanRings } from "./PlanRing";

const HOUR = 3_600_000;
const NOW = Date.parse("2026-10-24T12:00:00Z");

const window = (id: string, kind: string, label: string, used: number, hoursLeft: number) => ({
  id,
  kind,
  label,
  usedPercent: used,
  windowDurationMins: kind === "session" ? 300 : 10_080,
  resetsAt: new Date(NOW + hoursLeft * HOUR).toISOString(),
});

const provider = (
  instanceId: string,
  driver: string,
  email: string,
  displayName: string | undefined,
  windows: ReadonlyArray<ReturnType<typeof window>>,
) => ({
  instanceId,
  driver,
  enabled: true,
  installed: true,
  availability: "available",
  displayName,
  auth: { status: "authenticated", email, label: "Max" },
  usageLimits: { checkedAt: new Date(NOW).toISOString(), windows },
});

const NEW_CELLS = { instanceId: "work", model: "claude-opus-5-5" };
const setNewCells = vi.fn();

const PRESENTATIONS = new Map([
  [
    "e1",
    {
      entry: { target: { label: "Mac" } },
      serverConfig: {
        settings: { defaultModelSelection: NEW_CELLS },
        providers: [
          // Aski's instance rides Work's folder, listed first: it never names the plan.
          provider("aski", "claudeAgent", "work@example.com", "Aski", [
            window("five_hour", "session", "Session", 34, 3),
            window("seven_day", "weekly", "Weekly", 66, 50),
            window("fable", "weekly", "Weekly · Fable", 61, 50),
          ]),
          provider("work", "claudeAgent", "work@example.com", "Work", [
            window("five_hour", "session", "Session", 34, 3),
            window("seven_day", "weekly", "Weekly", 66, 50),
            window("fable", "weekly", "Weekly · Fable", 61, 50),
          ]),
          provider("home", "claudeAgent", "home@example.com", "Home", [
            window("five_hour", "session", "Session", 8, 4),
            window("seven_day", "weekly", "Weekly", 23, 120),
          ]),
          provider("spare", "claudeAgent", "spare@example.com", "Spare", [
            window("five_hour", "session", "Session", 100, 0.75),
            window("seven_day", "weekly", "Weekly", 71, 90),
          ]),
          {
            instanceId: "claudeAgent_3",
            driver: "claudeAgent",
            enabled: true,
            installed: true,
            availability: "available",
            displayName: "Claude 3",
            auth: { status: "unauthenticated" },
          },
        ],
      },
    },
  ],
]) as unknown as LimitPresentations;

// The adapter reads the app's atoms; the ring needs only these from it.
vi.mock("../upstream/limits", async () => ({
  ...(await import("../upstream/limitAccounts")),
  formatDuration: (ms: number) => `${Math.round(ms / 60_000)}m`,
  showLimitsOnUsage: () => undefined,
  useLimitPresentations: () => PRESENTATIONS,
  useChatWork: () => ({ working: new Map([["e1:work", 2]]), lastWritten: "e1:work" }),
  useClockFormat: () => (at: number) => new Date(at).toISOString().slice(11, 16),
  useSetNewCellsSelection: () => setNewCells,
}));

vi.mock("./clock", () => ({ useMinute: () => NOW }));

const addClaudeAccount = vi.fn(async () => true);
vi.mock("../upstream/login", () => ({
  useAccounts: () => ({
    environmentId: "e1",
    sources: [],
    takenIds: new Set(["claudeAgent", "work", "home", "spare", "claudeAgent_3"]),
    takenHomes: new Set<string>(),
  }),
  useAddClaudeAccount: () => addClaudeAccount,
}));

const navigate = vi.fn();
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  useNavigate: () => navigate,
}));

// The Mac's own answer: Aski's instance shares Work's folder, so its renewal is Work's.
vi.mock("../limits/useRenewals", () => ({
  useRenewals: () => new Map([["e1:aski", Date.parse("2026-11-29T10:00:00Z")]]),
}));

describe("the plan ring", () => {
  it("shows the plan you're on and opens every plan on a click, that plan first", async () => {
    await using screen = await render(
      <div style={{ padding: 16, width: 48 }}>
        <PlanRing on={false} place="rail" />
      </div>,
    );
    const ring = screen.getByRole("button", { name: /Work: 66% used/ });
    await expect.element(ring).toHaveTextContent("66");
    // Fable's own week, 61% used, sits in the machined inner lane inside the plan's outer band.
    const model = ring
      .element()
      .querySelector<SVGPathElement>("[data-stemcells-gauge-fill][data-model]")!;
    expect(Number(model.getAttribute("data-used"))).toBe(61);
    expect(model.getAttribute("d")).toBeTruthy();
    await ring.click();
    const names = screen.getByText("Limits");
    await expect.element(names).toBeVisible();
    const plans = [
      ...document.querySelectorAll("[data-stemcells-plans-name] > span:nth-of-type(1)"),
    ].map((name) => name.textContent);
    // The plan you're on, then the most room, the plan that is out last.
    expect(plans).toEqual(["Work", "Home", "Spare"]);
    const rows = [...document.querySelectorAll("[data-stemcells-plans-label]")].map(
      (label) => label.textContent,
    );
    expect(rows.slice(0, 3)).toEqual(["Session", "Week", "Fable"]);
    // The card names each plan alone: its tier and renewal are the Usage page's.
    expect(document.querySelectorAll("[data-stemcells-plans-name] > small")).toHaveLength(0);
  });

  it("marks an even pace, says where new Cells start where there is a choice, moves them, and keeps signed-out accounts", async () => {
    await using screen = await render(
      <div style={{ padding: 16, width: 48 }}>
        <PlanRing on={false} place="head" />
      </div>,
    );
    // The ring's notch: Work's binding window is the week, 50 of 168 hours left.
    expect(
      document.querySelectorAll("[data-stemcells-gauge] [data-stemcells-pace-notch]"),
    ).toHaveLength(1);
    await screen.getByRole("button", { name: /Work: 66% used/ }).click();
    await expect.element(screen.getByText(/New Cells start here/)).toBeVisible();
    // Home and Spare are Claude accounts too: each offers to take new Cells.
    const moves = screen.getByRole("button", { name: "Start new Cells here" });
    await expect.element(moves.first()).toBeVisible();
    await moves.first().click();
    expect(setNewCells).toHaveBeenCalledWith("e1", { ...NEW_CELLS, instanceId: "home" });
    await expect.element(screen.getByText("Signed out")).toBeVisible();
    await expect.element(screen.getByText("Claude 3")).toBeVisible();
    // A new account is a folder of its own, then Settings › Providers, where it signs in.
    await screen.getByRole("button", { name: /^Add a Claude account/ }).click();
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: "/settings/providers" }));
    expect(addClaudeAccount).toHaveBeenCalledWith(
      expect.objectContaining({ instanceId: expect.not.stringMatching(/^(work|home|spare)$/) }),
    );
  });

  it("lists every active plan in the capsule and opens the tapped plan first", async () => {
    await using screen = await render(
      <div style={{ padding: 16, display: "flex", gap: 4 }}>
        <PlanRings on={false} place="head" />
      </div>,
    );
    const buttons = screen.getByRole("button");
    expect(buttons.all()).toHaveLength(3);
    const home = screen.getByRole("button", { name: /Home: 23% used/ });
    await expect.element(home).toHaveTextContent("23");
    await home.click();
    const plans = [
      ...document.querySelectorAll("[data-stemcells-plans-name] > span:nth-of-type(1)"),
    ].map((name) => name.textContent);
    expect(plans[0]).toBe("Home");
  });
});
