// oxlint-disable effecttsgo/global-date -- a subscription's months are calendar months, counted in UTC.
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

/** The two fields of Claude Code's profile (`.claude.json`) a renewal reads; every other is dropped unread. */
const Profile = Schema.Struct({
  oauthAccount: Schema.optional(
    Schema.NullOr(
      Schema.Struct({
        subscriptionCreatedAt: Schema.optional(Schema.NullOr(Schema.String)),
        billingType: Schema.optional(Schema.NullOr(Schema.String)),
      }),
    ),
  ),
});
const decodeProfile = Schema.decodeUnknownOption(Schema.fromJsonString(Profile));

/** When the account's subscription began, epoch ms; null without one ("stripe_subscription" and kin). */
export function subscriptionStartOf(profileText: string): number | null {
  const account = Option.getOrNull(decodeProfile(profileText))?.oauthAccount;
  const billing = account?.billingType;
  if (billing != null && !/subscription/i.test(billing)) return null;
  const started = Date.parse(account?.subscriptionCreatedAt ?? "");
  return Number.isFinite(started) ? started : null;
}

/**
 * The first renewal after `now` of a monthly subscription that began at `startedAt`: on the day of
 * the month it began, the month's last day when shorter (a 31st renews Feb 28), at its hour.
 */
export function nextRenewal(startedAt: number, now: number): number {
  if (startedAt > now) return startedAt;
  const start = new Date(startedAt);
  const day = start.getUTCDate();
  const on = (year: number, month: number) =>
    Date.UTC(
      year,
      month,
      Math.min(day, new Date(Date.UTC(year, month + 1, 0)).getUTCDate()),
      start.getUTCHours(),
      start.getUTCMinutes(),
      start.getUTCSeconds(),
      start.getUTCMilliseconds(),
    );
  const today = new Date(now);
  const thisMonth = on(today.getUTCFullYear(), today.getUTCMonth());
  return thisMonth > now ? thisMonth : on(today.getUTCFullYear(), today.getUTCMonth() + 1);
}
