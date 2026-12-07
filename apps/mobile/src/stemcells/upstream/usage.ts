// What the phone's usage chart takes from upstream's usage screen: the props its chart is
// handed and the totals in them, the colours upstream gives each provider, and its formats. Usage ›
// Devices takes the screen's period control and its day labels.

export type { UsageProviderKind } from "@t3tools/contracts";
export type { DailyTotals } from "@t3tools/shared/usageMerge";
export {
  formatDayShort,
  formatHourShort,
  formatTokens,
  formatUsd,
} from "@t3tools/shared/usageFormat";

export { SegmentedControl, type SegmentedControlProps } from "../../components/ui/SegmentedControl";
export { useAppearancePreferences } from "../../features/settings/appearance/AppearancePreferencesProvider";
export { useFormattingLocale } from "../../i18n/formattingLocale";
export type { UsageDailyChartProps } from "../../features/usage/UsageDailyChart";
export { usageAxisDayLabel, usageAxisHourLabel } from "../../features/usage/usageAxisLabels";
export type { UsageChartMetric } from "../../features/usage/usageChartData";
export { useProviderColors } from "../../features/usage/usageProviders";
