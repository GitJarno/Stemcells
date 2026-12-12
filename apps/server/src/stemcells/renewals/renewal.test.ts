// oxlint-disable effecttsgo/global-date -- dates as `renewal.ts` counts them.
import { describe, expect, it } from "vite-plus/test";

import { nextRenewal, subscriptionStartOf } from "./renewal.ts";

const at = (iso: string) => Date.parse(iso);
const next = (started: string, now: string) =>
  new Date(nextRenewal(at(started), at(now))).toISOString();

describe("a subscription's next renewal", () => {
  it("comes on the day of the month it began, this month or the next", () => {
    expect(next("2025-03-29T10:00:00.000Z", "2026-11-28T12:00:00.000Z")).toBe(
      "2026-11-29T10:00:00.000Z",
    );
    expect(next("2025-03-05T10:00:00.000Z", "2026-11-28T12:00:00.000Z")).toBe(
      "2026-12-05T10:00:00.000Z",
    );
    expect(next("2025-03-05T10:00:00.000Z", "2026-12-28T12:00:00.000Z")).toBe(
      "2027-01-05T10:00:00.000Z",
    );
  });

  it("on the day itself, is today until the hour it began, then next month", () => {
    expect(next("2025-03-28T15:00:00.000Z", "2026-11-28T12:00:00.000Z")).toBe(
      "2026-11-28T15:00:00.000Z",
    );
    expect(next("2025-03-28T09:00:00.000Z", "2026-11-28T12:00:00.000Z")).toBe(
      "2026-12-28T09:00:00.000Z",
    );
  });

  it("from a 31st, comes on a shorter month's last day and back on the 31st after", () => {
    expect(next("2025-01-31T08:00:00.000Z", "2027-02-10T00:00:00.000Z")).toBe(
      "2027-02-28T08:00:00.000Z",
    );
    expect(next("2025-01-31T08:00:00.000Z", "2028-02-10T00:00:00.000Z")).toBe(
      "2028-02-29T08:00:00.000Z",
    );
    expect(next("2025-01-31T08:00:00.000Z", "2027-02-28T09:00:00.000Z")).toBe(
      "2027-03-31T08:00:00.000Z",
    );
    expect(next("2025-01-31T08:00:00.000Z", "2026-11-28T00:00:00.000Z")).toBe(
      "2026-11-30T08:00:00.000Z",
    );
  });

  it("is its start while that is still ahead", () => {
    expect(next("2026-12-02T08:00:00.000Z", "2026-11-28T00:00:00.000Z")).toBe(
      "2026-12-02T08:00:00.000Z",
    );
  });
});

describe("a profile's subscription start", () => {
  it("reads Claude Code's microsecond timestamp", () => {
    const profile = JSON.stringify({
      oauthAccount: {
        subscriptionCreatedAt: "2025-03-29T10:00:00.123456Z",
        billingType: "stripe_subscription",
      },
    });
    expect(subscriptionStartOf(profile)).toBe(at("2025-03-29T10:00:00.123Z"));
  });

  it("is none without a subscription, a date, or a profile that parses", () => {
    const of = (oauthAccount: unknown) => subscriptionStartOf(JSON.stringify({ oauthAccount }));
    expect(of({ subscriptionCreatedAt: "2025-03-29T10:00:00Z", billingType: "none" })).toBe(null);
    expect(of({ billingType: "stripe_subscription" })).toBe(null);
    expect(of({ subscriptionCreatedAt: "soon" })).toBe(null);
    expect(of(null)).toBe(null);
    expect(subscriptionStartOf("{")).toBe(null);
    expect(subscriptionStartOf("{}")).toBe(null);
  });
});
