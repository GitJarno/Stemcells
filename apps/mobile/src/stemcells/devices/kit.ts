// Usage › Devices' rules and words, as the Mac reads them: each device's tone, curve geometry,
// split ratios and every word the view shows. Imported here and nowhere else, so
// `cell/hermes.test.ts` reads them for calls the phone lacks.

export type {
  DeviceHour,
  DevicesSummary,
  DeviceTotal,
} from "../../../../../stemcells/devices/devices.ts";
export {
  bucketsOf,
  type DevicePath,
  type DeviceSeries,
  type DeviceTone,
  isHourlySummary,
  pathsOf,
  peakBucketOf,
  seriesOf,
  type TimeBucket,
  tonesOf,
} from "../../../../../stemcells/devices/view.ts";
export {
  CHART_LABEL,
  COULD_NOT_READ,
  DAILY_MESSAGES,
  DEVICES_TAB,
  deviceCount,
  deviceMeta,
  footnote,
  HOURLY_MESSAGES,
  MESSAGES_SENT,
  NOTHING_SENT,
  percentOf,
  scorecardSubtitle,
} from "../../../../../stemcells/words/devices.ts";
